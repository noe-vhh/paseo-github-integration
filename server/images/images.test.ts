import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ghMock = vi.fn(async (_args: string[]) => "secret-token\n");
vi.mock("../github/gh", () => ({ gh: (args: string[]) => ghMock(args) }));

const ATTACHMENT = "https://github.com/user-attachments/assets/1111";
const SIGNED_S3 = "https://private-bucket.s3.amazonaws.com/signed?X-Amz-Signature=abc";

type Call = { url: string; authorization: string | null };
let calls: Call[] = [];

function respond(status: number, headers: Record<string, string> = {}, body = "x"): Response {
  return new Response(body, { status, headers });
}

/** Stubs `fetch` with a queue of answers, recording each URL and whether it carried the token. */
function stubFetch(...answers: Response[]) {
  const queue = [...answers];
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url: String(url), authorization: init?.headers?.Authorization ?? null });
      const next = queue.shift();
      if (next === undefined) throw new Error("fetch called more often than the test expected");
      return next;
    }),
  );
}

async function load(url: string) {
  // A fresh module per test: the token memo and the image cache are module state.
  vi.resetModules();
  const { loadImageHandler } = await import("./images");
  return loadImageHandler({ url });
}

const png = { "content-type": "image/png" };

beforeEach(() => {
  ghMock.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("which URLs the daemon will fetch", () => {
  it("refuses a host that is not GitHub's, without making any request", async () => {
    stubFetch();
    await expect(load("https://evil.example/a.png")).rejects.toThrow(/Only images hosted on GitHub/);
    expect(calls).toHaveLength(0);
    expect(ghMock).not.toHaveBeenCalled();
  });

  it("refuses a github.com path outside /user-attachments/, so a comment cannot pick an authenticated URL", async () => {
    stubFetch();
    await expect(load("https://github.com/someone/repo/raw/main/a.png")).rejects.toThrow(/Only images hosted on GitHub/);
    expect(calls).toHaveLength(0);
  });
});

describe("the token on a redirect chain", () => {
  it("is sent to the attachment URL, then withheld from the signed non-GitHub URL it redirects to", async () => {
    stubFetch(respond(302, { location: SIGNED_S3 }), respond(200, png));
    const { dataUrl } = await load(ATTACHMENT);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(calls).toEqual([
      { url: ATTACHMENT, authorization: "token secret-token" },
      { url: SIGNED_S3, authorization: null },
    ]);
  });

  it("is sent to raw.githubusercontent.com, which answers 404 without it for a private repository", async () => {
    const raw = "https://raw.githubusercontent.com/o/r/main/a.png";
    stubFetch(respond(302, { location: raw }), respond(200, png));
    await load(ATTACHMENT);
    expect(calls[1]).toEqual({ url: raw, authorization: "token secret-token" });
  });

  it("is withheld from other githubusercontent.com hosts, whose URLs are signed or public", async () => {
    const signed = "https://private-user-images.githubusercontent.com/1/a.png?jwt=abc";
    stubFetch(respond(302, { location: signed }), respond(200, png));
    await load(ATTACHMENT);
    expect(calls[1]).toEqual({ url: signed, authorization: null });
  });

  it("is withheld from a public image fetched directly from a githubusercontent.com host", async () => {
    const direct = "https://user-images.githubusercontent.com/1/a.png";
    stubFetch(respond(200, png));
    await load(direct);
    expect(calls).toEqual([{ url: direct, authorization: null }]);
    expect(ghMock).not.toHaveBeenCalled(); // and the token is not even looked up
  });

  it("resolves a relative Location against the hop it came from", async () => {
    stubFetch(respond(302, { location: "/user-attachments/assets/2222" }), respond(200, png));
    await load(ATTACHMENT);
    expect(calls[1]?.url).toBe("https://github.com/user-attachments/assets/2222");
  });

  it("gives up after five redirects instead of following forever", async () => {
    const hop = () => respond(302, { location: SIGNED_S3 });
    stubFetch(hop(), hop(), hop(), hop(), hop(), hop());
    await expect(load(ATTACHMENT)).rejects.toThrow(/Too many redirects/);
    expect(calls).toHaveLength(6);
  });

  it("reports a redirect with no Location as the failure it is", async () => {
    stubFetch(respond(302));
    await expect(load(ATTACHMENT)).rejects.toThrow(/answered 302/);
  });
});

describe("what comes back", () => {
  it("rejects a response that is not an image", async () => {
    stubFetch(respond(200, { "content-type": "text/html; charset=utf-8" }));
    await expect(load(ATTACHMENT)).rejects.toThrow(/Not an image/);
  });

  it("rejects a failed status", async () => {
    stubFetch(respond(404, png));
    await expect(load(ATTACHMENT)).rejects.toThrow(/answered 404/);
  });

  it("rejects an image whose declared size is over the limit, before reading it", async () => {
    stubFetch(respond(200, { ...png, "content-length": String(5 * 1024 * 1024) }));
    await expect(load(ATTACHMENT)).rejects.toThrow(/too large/);
  });

  it("rejects an image over the limit even when the server declared nothing", async () => {
    stubFetch(respond(200, png, "x".repeat(4 * 1024 * 1024 + 1)));
    await expect(load(ATTACHMENT)).rejects.toThrow(/too large/);
  });

  it("reads the media type without its parameters", async () => {
    stubFetch(respond(200, { "content-type": "image/svg+xml; charset=utf-8" }, "<svg/>"));
    const { dataUrl } = await load(ATTACHMENT);
    expect(dataUrl).toBe(`data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`);
  });
});

describe("the image cache", () => {
  it("serves a repeat request without fetching again", async () => {
    vi.resetModules();
    const { loadImageHandler } = await import("./images");
    stubFetch(respond(200, png));
    const first = await loadImageHandler({ url: ATTACHMENT });
    const second = await loadImageHandler({ url: ATTACHMENT });
    expect(second).toEqual(first);
    expect(calls).toHaveLength(1);
  });

  it("looks the token up once for several images in a row", async () => {
    vi.resetModules();
    const { loadImageHandler } = await import("./images");
    stubFetch(respond(200, png), respond(200, png));
    await loadImageHandler({ url: `${ATTACHMENT}a` });
    await loadImageHandler({ url: `${ATTACHMENT}b` });
    expect(ghMock).toHaveBeenCalledTimes(1);
  });
});

describe("the image cache bounds", () => {
  const urlN = (n: number) => `https://github.com/user-attachments/assets/${n}`;

  async function freshHandler() {
    vi.resetModules();
    return (await import("./images")).loadImageHandler;
  }

  it("evicts the least recently used image once there are more than 24", async () => {
    const handler = await freshHandler();
    stubFetch(...Array.from({ length: 30 }, () => respond(200, png)));
    for (let n = 1; n <= 24; n++) await handler({ url: urlN(n) });
    await handler({ url: urlN(1) }); // a hit: image 1 is now the most recently used
    await handler({ url: urlN(25) }); // pushes the oldest out: that is image 2, not 1
    const before = calls.length;
    await handler({ url: urlN(1) });
    expect(calls.length).toBe(before); // still cached
    await handler({ url: urlN(2) });
    expect(calls.length).toBe(before + 1); // was evicted, so fetched again
  });

  it("evicts by total size too, so a few large images cannot hold ~130 MiB", async () => {
    const handler = await freshHandler();
    const big = "x".repeat(3 * 1024 * 1024); // ~4 MiB once base64-encoded
    stubFetch(...Array.from({ length: 12 }, () => respond(200, png, big)));
    for (let n = 1; n <= 9; n++) await handler({ url: urlN(n) });
    const before = calls.length;
    await handler({ url: urlN(9) });
    expect(calls.length).toBe(before); // the newest is kept
    await handler({ url: urlN(1) });
    expect(calls.length).toBe(before + 1); // the oldest went to stay under 32 MiB
  });
});
