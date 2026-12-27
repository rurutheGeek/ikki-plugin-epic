const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./ikki.js");

const pages = {
  "": { responseMetadata: { nextCursor: "more" }, records: [
    { namespace: "n1", catalogItemId: "i1", appName: "One", sandboxType: "PUBLIC" },
    { namespace: "ue", catalogItemId: "i2", appName: "Assets", sandboxType: "PUBLIC" },
    { namespace: "n3", catalogItemId: "i3", appName: "Test", sandboxType: "PRIVATE" },
  ] },
  more: { responseMetadata: {}, records: [
    { namespace: "n1", catalogItemId: "i4", appName: "Addon", sandboxType: "PUBLIC" },
    { namespace: "n5", catalogItemId: "i5", appName: "Tool", sandboxType: "PUBLIC" },
    { namespace: "n6", catalogItemId: "i6", appName: "Six", sandboxType: "PUBLIC" },
    { namespace: "n8", catalogItemId: "i8", sandboxType: "PUBLIC" },
  ] },
};
const catalog = {
  i1: { title: "First Game®", categories: [{ path: "public" }, { path: "games" }, { path: "applications" }] },
  i4: { title: "First Game: More", mainGameItem: { id: "i1" } },
  i5: { title: "A Tool", categories: [{ path: "software" }] },
  i6: { title: "Second Game" },
};

const epic = (lang = "en") => load(lang, ({ url, headers, body }, store) => {
  if (url.pathname.endsWith("/oauth/token")) return store.token(body);
  if (!store.loggedIn(headers)) return new Response("", { status: 401 });
  if (url.pathname.startsWith("/library/")) return Response.json(pages[url.searchParams.get("cursor") ?? ""]);
  const id = url.searchParams.get("id");
  return Response.json({ [id]: catalog[id] });
});

test("the games somebody owns, without add-ons, software and Unreal Engine", async () => {
  const p = epic();
  await p.login('{"redirectUrl":"https://localhost/launcher/authorized?code=g00dc0de","authorizationCode":"g00dc0de","exchangeCode":null,"sid":null}');
  assert.deepEqual(p.session(), { refresh_token: "refresh1" });
  const want = [
    { lot: "video_game", title: "First Game", store_ids: { epic: "i1" } },
    { lot: "video_game", title: "Second Game", store_ids: { epic: "i6" } },
  ];
  assert.deepEqual(await p.run(), want);
  assert.deepEqual(await p.run(), want);
  assert.deepEqual(p.session(), { refresh_token: "refresh3" });
  assert.equal(p.asked.filter((x) => x.includes("/catalog/")).length, 4, "the catalog is asked once for each item");
  assert.ok(!p.asked.some((x) => /g00dc0de|refresh\d|access\d/.test(x)), "a secret is in an address");
});

test("what goes wrong is explained", async () => {
  await assert.rejects(epic().login("nothing here"), /not the authorizationCode/);
  await assert.rejects(epic().login("wr0ng"), /log in again/);
  await assert.rejects(epic("ja").login("wr0ng"), /ログインし直して/);
  const p = epic();
  await p.login("g00dc0de");
  p.store.over = true;
  await assert.rejects(p.run(), /has ended/);
});
