// Only these repositories publish OMINO builds. Never accept a download URL from a manifest.
export const releaseRepos = ["smdgamekingindo-TN/OMINO", "SMDHussain912/OMINO"] as const;
export const androidPackages = {
  customer: "com.omino.client",
  rider: "com.omino.rider",
  merchant: "com.omino.merchant",
} as const;

export function selectAndroidUpdate(
  manifest: unknown, packageId: string, installed: number, repository: string,
) {
  if (!releaseRepos.some(repo => repo === repository) || !Number.isSafeInteger(installed) || installed < 0) return null;
  const role = Object.keys(androidPackages).find(name =>
    androidPackages[name as keyof typeof androidPackages] === packageId);
  if (!role || !manifest || typeof manifest !== "object") return null;
  const { tag, builds } = manifest as { tag?: unknown; builds?: Record<string, unknown> };
  if (typeof tag !== "string" || !/^omino-android-\d+-\d+$/.test(tag)) return null;
  const code = builds?.[packageId];
  if (typeof code !== "number" || !Number.isSafeInteger(code) || code <= installed) return null;
  return {
    code,
    url: `https://github.com/${repository}/releases/download/${tag}/omino-${role}.apk`,
  };
}

export async function findAndroidUpdate(packageId: string, installed: number, signal: AbortSignal) {
  const builds = await Promise.all(releaseRepos.map(async repo => {
    try {
      const response = await fetch(`https://github.com/${repo}/releases/latest/download/omino-updates.json`, { signal });
      if (!response.ok) return null;
      return selectAndroidUpdate(await response.json(), packageId, installed, repo);
    } catch {
      // Offline, first release pending or malformed metadata. Keep the app usable.
      return null;
    }
  }));
  return builds.reduce((best, next) => next && (!best || next.code > best.code) ? next : best, null as typeof builds[number]);
}
