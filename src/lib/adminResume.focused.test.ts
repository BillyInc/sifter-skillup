/** The page an admin is sent back to is never focused guidance, which has no sidebar. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getAdminResume, saveAdminResume } from "./adminResume";

const KEY = "@levelup_admin_resume_v1:a1";
const FOCUSED = [
  "/(admin)/workspace-explore/admission?mode=programme&admin=1&guidance_entry=%2Fadmin%2Fsession&focus=guidance",
  "/(admin)/workspace-explore/admission?journey=guided_subject_discovery&admin=1",
  "/(admin)/workspace-explore/admission?journey_mode=guided_subject_discovery",
  "/(admin)/workspace-explore/pathways?guided=1&domain_id=D001",
];
beforeEach(() => AsyncStorage.clear());

it.each(FOCUSED)("ignores one this device already remembers: %s", async (href) => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ href, label: "Admission guidance", updatedAt: "2026-12-20T10:00:00.000Z" }));
  expect(await getAdminResume("a1")).toBeNull();
});

it.each(FOCUSED)("keeps the last ordinary page instead of saving %s", async (href) => {
  await saveAdminResume({ href: "/(admin)/skills-gap?programme_id=P1", label: "Programme skills review" }, "a1");
  await saveAdminResume({ href, label: "Admission guidance" }, "a1");
  expect(JSON.parse((await AsyncStorage.getItem(KEY))!).href).toBe("/(admin)/skills-gap?programme_id=P1");
});

it("still reopens ordinary pages, also in the Knowledge library", async () => {
  const href = "/(admin)/workspace-explore/admission?mode=programme&admin=1&q=focus%3Dguidance";
  await saveAdminResume({ href, label: "Admission guidance" }, "a1");
  expect((await getAdminResume("a1"))?.href).toBe(href);
});
