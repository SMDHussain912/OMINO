import { androidPackages, findAndroidUpdate } from "@omino/shared";
import { NextResponse } from "next/server";

const repository = "smdgamekingindo-TN/OMINO";
type Artifact = {
  name: string; expired: boolean; id: number;
  workflow_run?: { id: number; head_branch: string; repository_id: number; head_repository_id: number };
};

export async function GET(request: Request, { params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== "customer" && role !== "merchant" && role !== "rider") {
    return new Response("Unknown app", { status: 404 });
  }
  const url = process.env[`OMINO_${role.toUpperCase()}_ANDROID_URL`];
  if (url && URL.canParse(url) && new URL(url).protocol === "https:") return NextResponse.redirect(url);

  const release = await findAndroidUpdate(androidPackages[role], 0, AbortSignal.timeout(5000));
  if (release) return NextResponse.redirect(release.url);

  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/actions/artifacts?name=omino-${role}-apk&per_page=20`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 300 },
    });
    if (response.ok) {
      const { artifacts }: { artifacts: Artifact[] } = await response.json();
      const artifact = artifacts.find(a => !a.expired && a.name === `omino-${role}-apk` &&
        a.workflow_run?.head_branch === "main" && a.workflow_run.repository_id === a.workflow_run.head_repository_id);
      if (artifact?.workflow_run) {
        return NextResponse.redirect(`https://github.com/${repository}/actions/runs/${artifact.workflow_run.id}/artifacts/${artifact.id}`);
      }
    }
  } catch {
    // Builds can expire or the GitHub API may be unavailable.
  }
  return NextResponse.redirect(new URL("/apps/unavailable", request.url));
}
