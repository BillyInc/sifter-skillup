import { API } from '../lib/api';
import { API_BASE } from '../lib/config';
import { readableBody } from '../lib/errors';

export interface EnsuredStarknetWallet {
  address: string;
  walletId?: string | null;
  publicKey?: string | null;
  created: boolean;
  persisted: boolean;
}

export async function ensureStarknetWallet(
  privyAccessToken: string,
): Promise<EnsuredStarknetWallet | null> {
  try {
    const sifterToken = await API.getToken();
    const response = await fetch(`${API_BASE}/api/wallets/create-starknet`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${privyAccessToken}`,
        'Content-Type': 'application/json',
        ...(sifterToken ? { 'X-Sifter-Token': sifterToken } : {}),
      },
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error([`Wallet ensure failed (${response.status})`, readableBody(text, 200)].filter(Boolean).join(': '));
    }

    const payload = await response.json();
    const data = payload?.data ?? payload;
    if (!data?.address) {
      throw new Error('Wallet ensure response did not include an address');
    }

    return {
      address: data.address,
      walletId: data.wallet_id ?? null,
      publicKey: data.public_key ?? null,
      created: Boolean(data.created),
      persisted: data.persisted !== false,
    };
  } catch (error) {
    console.error('[StarknetWallet] ensure failed:', error);
    return null;
  }
}
