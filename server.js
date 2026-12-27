// The games somebody owns on the Epic Games Store. Epic has no interface for
// this that is open to others, so this logs in the way its launcher does. The id
// and the secret are the launcher's, the same for everybody.
const ACCOUNT = "https://account-public-service-prod03.ol.epicgames.com";
const LIBRARY = "https://library-service.live.use1a.on.epicgames.com";
const CATALOG = "https://catalog-public-service-prod06.ol.epicgames.com";
const LAUNCHER = btoa("34a02cf8f4414e29b15921876da36f9a:daafbccc737745039dffe53d94fc76cf");

const OTHER = ["mods", "software", "addons", "digitalextras", "engines", "plugins"];

const say = (en, ja) => (ikki.lang === "ja" ? ja : en);

async function token(grant, expired) {
  const r = await fetch(`${ACCOUNT}/account/api/oauth/token`, {
    method: "POST",
    headers: { authorization: `Basic ${LAUNCHER}` },
    body: new URLSearchParams({ ...grant, token_type: "eg1" }),
  });
  if (r.ok) return r.json();
  const problem = await r.json().catch(() => ({}));
  if (problem.continuationUrl) { // new terms to accept, for example
    throw new Error(say(`Epic Games wants something from you first: ${problem.continuationUrl}`, `Epic Games で先に手続きが必要です：${problem.continuationUrl}`));
  }
  if (r.status === 400 || r.status === 401) throw new Error(expired);
  throw Object.assign(new Error(`Epic Games: ${r.status}`), { status: r.status });
}

// What the catalog says about an item, kept because it never changes and there
// is one request for each. "" stands for what is not a game of its own.
async function title({ namespace, catalogItemId: id }, headers) {
  const query = new URLSearchParams({ id, includeMainGameDetails: "true", country: "US", locale: "en" });
  const item = (await ikki.json(`${CATALOG}/catalog/api/shared/namespace/${encodeURIComponent(namespace)}/bulk/items?${query}`, { headers }))[id];
  if (!item || item.mainGameItem) return ""; // an add-on
  if ((item.categories ?? []).some((x) => OTHER.includes(x.path.split("/")[0]))) return "";
  return (item.title ?? "").trim();
}

ikki.integration("epic_library", {
  // the code alone, or all of the page it is on
  async login({ settings }) {
    const code = /"authorizationCode"\s*:\s*"(\w+)"/.exec(settings.code)?.[1] ?? settings.code.trim().replace(/^"|"$/g, "");
    if (!/^\w+$/.test(code)) {
      throw new Error(say("This is not the authorizationCode. If the page shows null, log in again.",
        "authorizationCode ではありません。null と表示されたときは、ログインし直してください。"));
    }
    const { refresh_token } = await token({ grant_type: "authorization_code", code },
      say("Epic Games does not accept the code. It works once and only for some minutes: log in again.",
        "Epic Games がコードを受け付けません。コードは数分間・1回だけ有効です。ログインし直してください。"));
    return { refresh_token };
  },

  async run({ session, keep }) {
    const { access_token, refresh_token } = await token({ grant_type: "refresh_token", refresh_token: session.refresh_token },
      say("The login to Epic Games has ended. Delete the integration and create it again.", "Epic Games のログインが切れました。連携を削除して、作り直してください。"));
    await keep({ refresh_token });
    const headers = { authorization: `bearer ${access_token}` };

    const items = new Map();
    for (let cursor = ""; ;) {
      const query = new URLSearchParams({ includeMetadata: "true", ...(cursor && { cursor }) });
      const { records = [], responseMetadata } = await ikki.json(`${LIBRARY}/library/api/public/items?${query}`, { headers });
      for (const x of records) {
        // "ue" is what belongs to Unreal Engine
        if (x.namespace !== "ue" && x.sandboxType !== "PRIVATE" && x.appName && x.appName !== "1" && x.catalogItemId) items.set(x.catalogItemId, x);
      }
      cursor = responseMetadata?.nextCursor;
      if (!cursor) break;
    }

    const titles = (await ikki.data.get("titles")) ?? {};
    const fresh = [...items.values()].filter((x) => titles[x.catalogItemId] === undefined);
    for (let i = 0; i < fresh.length; i += 8) {
      await Promise.all(fresh.slice(i, i + 8).map(async (x) => { titles[x.catalogItemId] = await title(x, headers); }));
      if (i % 80 === 72 || i + 8 >= fresh.length) await ikki.data.set("titles", titles); // a run that is cut off goes on from there
    }
    return [...items.keys()].filter((id) => titles[id]).map((id) => ({
      lot: "video_game",
      title: titles[id].replace(/[™®©]/g, "").trim(),
      store_ids: { epic: id },
    }));
  },
});
