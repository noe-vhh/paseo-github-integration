import { describe, expect, it } from "vitest";
import { carriesGitHubToken, isGitHubImageHost } from "./image-host";

describe("isGitHubImageHost", () => {
  it("accepts a github.com user-attachments URL", () => {
    expect(isGitHubImageHost("https://github.com/user-attachments/assets/abc-123")).toBe(true);
  });

  it("accepts a githubusercontent.com URL", () => {
    expect(isGitHubImageHost("https://raw.githubusercontent.com/owner/repo/main/img.png")).toBe(true);
  });

  it("rejects a github.com path outside user-attachments", () => {
    expect(isGitHubImageHost("https://github.com/owner/repo/settings")).toBe(false);
  });

  it("rejects a non-https scheme", () => {
    expect(isGitHubImageHost("http://github.com/user-attachments/assets/abc-123")).toBe(false);
  });

  it("rejects a host-confusion attempt against githubusercontent.com", () => {
    expect(isGitHubImageHost("https://evil.example\\.githubusercontent.com/a.png")).toBe(false);
  });

  it("rejects a URL carrying credentials", () => {
    expect(isGitHubImageHost("https://user:pass@github.com/user-attachments/assets/abc")).toBe(false);
  });
});

describe("carriesGitHubToken", () => {
  it("is true for the two hosts that answer 404 without it", () => {
    expect(carriesGitHubToken("https://github.com/user-attachments/assets/abc-123")).toBe(true);
    expect(carriesGitHubToken("https://raw.githubusercontent.com/owner/repo/main/img.png")).toBe(true);
  });

  it("is false for every other githubusercontent.com host: signed or public URLs need no token", () => {
    expect(carriesGitHubToken("https://private-user-images.githubusercontent.com/1/a.png?jwt=x")).toBe(false);
    expect(carriesGitHubToken("https://user-images.githubusercontent.com/1/a.png")).toBe(false);
    expect(carriesGitHubToken("https://camo.githubusercontent.com/abc")).toBe(false);
  });

  it("is false for a non-GitHub host, such as the signed storage URL a redirect lands on", () => {
    expect(carriesGitHubToken("https://bucket.s3.amazonaws.com/signed?X-Amz-Signature=abc")).toBe(false);
  });

  it("is false for a github.com path outside user-attachments", () => {
    expect(carriesGitHubToken("https://github.com/owner/repo/settings")).toBe(false);
  });

  it("is false for a non-https URL, one with credentials, and a lookalike host", () => {
    expect(carriesGitHubToken("http://raw.githubusercontent.com/o/r/main/a.png")).toBe(false);
    expect(carriesGitHubToken("https://user:pass@raw.githubusercontent.com/o/r/main/a.png")).toBe(false);
    expect(carriesGitHubToken("https://raw.githubusercontent.com.evil.example/a.png")).toBe(false);
    expect(carriesGitHubToken("https://evil.example\\.raw.githubusercontent.com/a.png")).toBe(false);
  });

  it("is false for something that is not a URL", () => {
    expect(carriesGitHubToken("not a url")).toBe(false);
  });
});
