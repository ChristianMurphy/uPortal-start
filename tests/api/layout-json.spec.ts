import { test, expect, APIRequestContext } from "@playwright/test";
import { config } from "../general-config";
import { loginViaApi } from "../ux/utils/ux-general-utils";

/*
 * The layout as JSON. uPortal 6 removed the first version and the old address
 * that redirected to it. With the quickstart data they had answered 500 since
 * uPortal 5.0.
 */
const EXPECTED = {
  "layout.json": 404,
  "api/v1/dlm/layout.json": 404,
  "api/v4-3/dlm/layout.json": 200,
};

async function statuses(
  request: APIRequestContext,
): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const path of Object.keys(EXPECTED)) {
    const response = await request.get<unknown>(`${config.url}${path}`, {
      maxRedirects: 0,
    });
    result[path] = response.status();
  }
  return result;
}

test.describe("Layout as JSON", () => {
  test("a guest gets the current version only", async ({ request }) => {
    expect(await statuses(request)).toEqual(EXPECTED);
  });

  test("a signed-in user gets the current version only", async ({
    request,
  }) => {
    await loginViaApi(request, config.users.student);
    expect(await statuses(request)).toEqual(EXPECTED);
  });
});
