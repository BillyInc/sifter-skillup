"""Sign-in uses only an identity the provider, bot or wallet has confirmed."""
import asyncio
import hashlib
import hmac
import json
import urllib.parse

import pytest
from eth_account import Account
from eth_account.messages import encode_defunct
from fastapi import HTTPException

import auth
from auth import Auth
from services import privy_starknet

BOT_TOKEN = "123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-bc"


def _email(address, first=None, latest=None):
    return {"type": "email", "address": address, "verified_at": 1700000000,
            "first_verified_at": first, "latest_verified_at": latest}


def _address_for(monkeypatch, payload):
    async def fake_user(_did):
        return payload

    monkeypatch.setattr(privy_starknet, "get_privy_user", fake_user)
    return asyncio.run(privy_starknet.get_user_email("did:privy:x"))


class TestPrivyAddress:
    @pytest.mark.parametrize("times", [{"first": 5}, {"latest": 5}, {"first": 5, "latest": 9}])
    def test_a_confirmed_address_is_used(self, monkeypatch, times):
        assert _address_for(monkeypatch, {"linked_accounts": [_email("a@example.com", **times)]}) == "a@example.com"

    def test_an_address_not_confirmed_yet_is_not_used(self, monkeypatch):
        assert _address_for(monkeypatch, {"linked_accounts": [_email("a@example.com")]}) is None

    def test_the_confirmed_one_of_two_is_used(self, monkeypatch):
        accounts = [_email("a@example.com"), _email("b@example.com", latest=5)]
        assert _address_for(monkeypatch, {"linked_accounts": accounts}) == "b@example.com"

    @pytest.mark.parametrize("latest, expected", [(None, None), (5, "a@example.com")])
    def test_the_same_rule_for_a_top_level_address(self, monkeypatch, latest, expected):
        assert _address_for(monkeypatch, {"email": _email("a@example.com", latest=latest)}) == expected

    def test_a_user_without_an_address_has_none(self, monkeypatch):
        accounts = [{"type": "wallet", "address": "0x1", "latest_verified_at": 5}]
        assert _address_for(monkeypatch, {"linked_accounts": accounts}) is None


def _init_data(token):
    fields = {"auth_date": "1700000000", "user": json.dumps({"id": 7, "username": "t"})}
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    check = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    fields["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode(fields)


class TestTelegram:
    @pytest.mark.parametrize("configured", ["", "  ", None, "your-bot-token-from-botfather", "changeme:x", "123:placeholder"])
    def test_not_available_until_the_bot_is_configured(self, monkeypatch, configured):
        monkeypatch.setattr(auth.settings, "TELEGRAM_BOT_TOKEN", configured)
        with pytest.raises(HTTPException) as exc_info:
            Auth.verify_telegram_init_data(_init_data(configured or ""))
        assert exc_info.value.status_code == 503

    @pytest.mark.parametrize("configured", [BOT_TOKEN, f" {BOT_TOKEN}\n"])
    def test_a_configured_bot_signs_people_in(self, monkeypatch, configured):
        monkeypatch.setattr(auth.settings, "TELEGRAM_BOT_TOKEN", configured)
        assert Auth.verify_telegram_init_data(_init_data(BOT_TOKEN))["id"] == 7

    def test_data_from_another_bot_is_refused(self, monkeypatch):
        monkeypatch.setattr(auth.settings, "TELEGRAM_BOT_TOKEN", BOT_TOKEN)
        with pytest.raises(HTTPException) as exc_info:
            Auth.verify_telegram_init_data(_init_data(BOT_TOKEN + "x"))
        assert exc_info.value.status_code == 401


class TestWallet:
    WALLET = Account.from_key("0x" + "11" * 32)

    def _verify(self, message, address=None):
        signed = Account.sign_message(encode_defunct(text=message), self.WALLET.key)
        return Auth.verify_base_wallet(address or self.WALLET.address, signed.signature.hex(), message)

    @pytest.mark.parametrize("message", [
        "Sign in to Sifter LevelUp",
        "Sign in to Sifter Skill_Up\nAddress: 0x19e7\nTime: 1700000000000",  # earlier app versions
    ])
    def test_the_apps_own_message_signs_in(self, message):
        assert self._verify(message) is True

    @pytest.mark.parametrize("message", ["", "Hello", "other.example\nSign in to Sifter LevelUp"])
    def test_another_message_does_not(self, message):
        assert self._verify(message) is False

    def test_a_message_that_is_not_text_does_not(self):
        assert Auth.verify_base_wallet(self.WALLET.address, "0x00", None) is False

    def test_another_wallets_address_does_not(self):
        assert self._verify("Sign in to Sifter LevelUp", "0x" + "22" * 20) is False
