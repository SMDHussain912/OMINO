import { readFileSync, writeFileSync } from "node:fs";

const gradlePath = "apps/mobile/android/app/build.gradle";
const required = ["OMINO_KEYSTORE_PATH", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required signing environment variable: ${key}`);
}

let gradle = readFileSync(gradlePath, "utf8");
const signingBlock = `
    release {
      storeFile file(System.getenv("OMINO_KEYSTORE_PATH"))
      storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
      keyAlias System.getenv("ANDROID_KEY_ALIAS")
      keyPassword System.getenv("ANDROID_KEY_PASSWORD")
    }
`;
if (!gradle.includes("signingConfigs {")) throw new Error("Could not find Android signingConfigs block");
if (!gradle.includes('storeFile file(System.getenv("OMINO_KEYSTORE_PATH"))')) {
  gradle = gradle.replace("signingConfigs {", `signingConfigs {\n${signingBlock}`);
}
const releaseBuild = /release\s*\{[\s\S]*?signingConfig\s+signingConfigs\.debug/;
if (!releaseBuild.test(gradle)) throw new Error("Could not find release buildType debug signing reference");
gradle = gradle.replace(releaseBuild, match => match.replace("signingConfig signingConfigs.debug", "signingConfig signingConfigs.release"));
writeFileSync(gradlePath, gradle);
console.log("Configured release signing using GitHub Actions secrets.");
