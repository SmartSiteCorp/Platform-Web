import { execFileSync } from "node:child_process";

const commitRange = process.env.COMMIT_RANGE;
const commitMessagePattern =
  /^(feat|fix|docs|style|refactor|test|chore|ci|build|perf)(\([a-z0-9-]+\))?: .{1,100}$/;
const ignoredMessagePattern = /^(Merge |Revert ")/;
const legacyOrganizationRegistrationCommit = "948c4ba9afc868b6a47ec08707a868252de9f2a9";

if (!commitRange) {
  throw new Error("COMMIT_RANGE is required.");
}

const commitLog = execFileSync("git", ["log", "--format=%H%x09%s", commitRange], {
  encoding: "utf8",
});

const invalidSubjects = commitLog
  .split("\n")
  .filter((commit) => !commit.startsWith(`${legacyOrganizationRegistrationCommit}\t`))
  .map((commit) => commit.slice(commit.indexOf("\t") + 1))
  .map((subject) => subject.trim())
  .filter(Boolean)
  .filter((subject) => !ignoredMessagePattern.test(subject))
  .filter((subject) => !commitMessagePattern.test(subject));

if (invalidSubjects.length > 0) {
  console.error("Invalid commit messages:");

  for (const subject of invalidSubjects) {
    console.error(`- ${subject}`);
  }

  console.error("Expected format: type(scope): short message");
  console.error("Allowed types: feat, fix, docs, style, refactor, test, chore, ci, build, perf");

  process.exit(1);
}
