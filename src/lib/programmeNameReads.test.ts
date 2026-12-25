/** Course names lose their page codes where the app reads them, so no page has to. */
import { request } from "@/lib/api";
import { adminData } from "@/lib/adminData";
import { careerData } from "@/lib/careerData";

jest.mock("@/lib/api", () => ({ request: jest.fn(), API: { getToken: async () => null } }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, getAllKeys: async () => [], multiRemove: async () => undefined } }));

const stored = { id: "p1", name: "MASS COMMUNICATION — P12, P13, P14" };

it.each([
  ["search", () => careerData.searchCareer("mass")],
  ["the staff course list", () => adminData.getJambProgrammeOptions()],
])("in %s", async (_page, read) => {
  (request as jest.Mock).mockResolvedValue({ status: "real", data: { programmes: [stored] } });
  const shown = JSON.stringify(await read());
  expect(shown).toContain('"MASS COMMUNICATION"');
  expect(shown).not.toContain("P12");
});
