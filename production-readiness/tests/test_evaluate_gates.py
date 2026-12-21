"""Tests for the Production Readiness Gate engine. Standard library only.

Run from the repository root:
    python -I -m unittest discover -s production-readiness/tests -t production-readiness/tests
"""

from __future__ import annotations

import datetime as dt
import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ENGINE_PATH = Path(__file__).resolve().parent.parent / "scripts" / "evaluate-gates.py"
spec = importlib.util.spec_from_file_location("evaluate_gates", ENGINE_PATH)
eg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(eg)


def base_policy(**overrides):
    policy = {
        "policy_version": 1,
        "mode": "strict",
        "repository": "example/repo",
        "version_source": "package.json",
        "required_env_file": ".env.example",
        "required_env_keys": ["DATABASE_URL"],
        "licence_deny": ["AGPL-3.0"],
        "gates": [],
    }
    policy.update(overrides)
    return policy


class RepoFixture(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        (self.root / "package.json").write_text(json.dumps({"version": "1.2.3"}))
        (self.root / ".env.example").write_text("DATABASE_URL=postgres://x\n# PARMANA_DATABASE_CA_FILE=\n")

    def tearDown(self):
        self._tmp.cleanup()

    def ctx(self, policy=None, **extra):
        ctx = {"root": self.root, "manual_root": self.root, "policy": policy or base_policy(), "sha": "abc123",
               "version": "1.2.3", "skip_commands": False}
        ctx.update(extra)
        return ctx


class CommandCheckTests(RepoFixture):
    def test_exit_zero_passes(self):
        check = {"id": "c", "type": "command", "argv": ["python3", "-c", "print('ok')"], "timeout_s": 30}
        result = eg.check_command(check, self.ctx())
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(result.evidence["exit_code"], 0)
        self.assertEqual(len(result.evidence["output_sha256"]), 64)

    def test_nonzero_exit_fails(self):
        check = {"id": "c", "type": "command", "argv": ["python3", "-c", "import sys; sys.exit(3)"], "timeout_s": 30}
        result = eg.check_command(check, self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertEqual(result.evidence["exit_code"], 3)

    def test_timeout_fails(self):
        check = {"id": "c", "type": "command", "argv": ["python3", "-c", "import time; time.sleep(5)"], "timeout_s": 1}
        self.assertEqual(eg.check_command(check, self.ctx()).status, eg.FAIL)

    def test_missing_executable_fails(self):
        check = {"id": "c", "type": "command", "argv": ["no-such-binary-xyz"], "timeout_s": 5}
        result = eg.check_command(check, self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("not found", result.detail)

    def test_skip_commands_is_skipped_not_passed(self):
        check = {"id": "c", "type": "command", "argv": ["python3", "-c", "pass"]}
        self.assertEqual(eg.check_command(check, self.ctx(skip_commands=True)).status, eg.SKIPPED)


class CheckRunTests(RepoFixture):
    check = {"id": "ci", "type": "check_run", "names": ["build-and-test", "DCO"]}

    def test_fails_without_token(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(eg.check_check_runs(dict(self.check, wait_s=0), self.ctx()).status, eg.FAIL)

    def test_all_success_passes(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        runs = {"build-and-test": "success", "DCO": "success"}
        with mock.patch.dict(os.environ, env, clear=True), mock.patch.object(eg, "github_check_runs", return_value=runs):
            self.assertEqual(eg.check_check_runs(dict(self.check, wait_s=0), self.ctx()).status, eg.PASS)

    def test_missing_or_failed_run_fails(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        runs = {"build-and-test": "failure"}
        with mock.patch.dict(os.environ, env, clear=True), mock.patch.object(eg, "github_check_runs", return_value=runs):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("DCO=missing", result.detail)

    def test_waits_for_pending_run_then_passes(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        sequence = [{"build-and-test": "pending", "DCO": "success"},
                    {"build-and-test": "success", "DCO": "success"}]
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(eg, "github_check_runs", side_effect=sequence) as reads, \
                mock.patch.object(eg.time, "sleep") as sleep:
            result = eg.check_check_runs(dict(self.check, wait_s=600, poll_s=5), self.ctx())
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(reads.call_count, 2)
        sleep.assert_called_once_with(5)

    def test_missing_run_that_never_appears_fails_after_the_wait(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        runs = {"build-and-test": "success"}
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(eg, "github_check_runs", return_value=runs) as reads, \
                mock.patch.object(eg.time, "sleep") as sleep:
            result = eg.check_check_runs(dict(self.check, wait_s=0, poll_s=30), self.ctx())
        self.assertEqual(reads.call_count, 1)
        sleep.assert_not_called()
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("DCO=missing", result.detail)
        self.assertIn("still waiting", result.detail)

    def test_failed_run_is_not_waited_for(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        runs = {"build-and-test": "failure", "DCO": "success"}
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(eg, "github_check_runs", return_value=runs) as reads, \
                mock.patch.object(eg.time, "sleep") as sleep:
            result = eg.check_check_runs(dict(self.check, wait_s=900), self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertEqual(reads.call_count, 1)
        sleep.assert_not_called()

    def test_neutral_or_pending_is_not_success(self):
        env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}
        runs = {"build-and-test": "neutral", "DCO": "pending"}
        with mock.patch.dict(os.environ, env, clear=True), mock.patch.object(eg, "github_check_runs", return_value=runs):
            self.assertEqual(eg.check_check_runs(dict(self.check, wait_s=0), self.ctx()).status, eg.FAIL)


class MergedPullRequestCheckTests(RepoFixture):
    """A check marked from_merged_pull_request reads the checks on the pull request's head."""

    check = {"id": "dep", "type": "check_run", "names": ["dependency-review"], "from_merged_pull_request": True}
    env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}

    def test_no_merged_pull_request_fails(self):
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=None):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("no merged pull request", result.detail)

    def test_reads_the_pull_request_head_not_the_merge_commit(self):
        runs_by_sha = {"pr-head-sha": {"dependency-review": "success"}}
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=(815, "pr-head-sha")), \
                mock.patch.object(eg, "github_check_runs", side_effect=lambda repo, sha, token: runs_by_sha.get(sha, {})) as reads:
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx())
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(reads.call_args.args[1], "pr-head-sha")
        self.assertEqual(result.evidence["pull_request"], 815)

    def test_pull_request_run_before_merge_reads_the_head_commit(self):
        runs_by_sha = {"abc123": {"dependency-review": "success"}}
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=None), \
                mock.patch.object(eg, "github_check_runs", side_effect=lambda repo, sha, token: runs_by_sha.get(sha, {})) as reads:
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx(event="pull_request"))
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(reads.call_args.args[1], "abc123")
        self.assertEqual(result.evidence["basis"], "pre-merge: head of the open pull request")
        self.assertNotIn("pull_request", result.evidence)

    def test_pull_request_run_before_merge_fails_on_a_failed_review(self):
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=None), \
                mock.patch.object(eg, "github_check_runs", return_value={"dependency-review": "failure"}):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx(event="pull_request"))
        self.assertEqual(result.status, eg.FAIL)

    def test_pull_request_run_before_merge_fails_when_no_review_ran(self):
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=None), \
                mock.patch.object(eg, "github_check_runs", return_value={}):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx(event="pull_request"))
        self.assertEqual(result.status, eg.FAIL)

    def test_push_run_without_a_merged_pull_request_still_fails(self):
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=None), \
                mock.patch.object(eg, "github_check_runs", return_value={"dependency-review": "success"}):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx(event="push"))
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("no merged pull request", result.detail)

    def test_failed_review_on_the_pull_request_fails(self):
        with mock.patch.dict(os.environ, self.env, clear=True), \
                mock.patch.object(eg, "merged_pull_request_head", return_value=(815, "pr-head-sha")), \
                mock.patch.object(eg, "github_check_runs", return_value={"dependency-review": "failure"}):
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx())
        self.assertEqual(result.status, eg.FAIL)

    def test_merged_pull_request_lookup_matches_the_merge_commit_only(self):
        pulls = [
            {"number": 1, "merged_at": "2026-11-29T00:00:00Z", "merge_commit_sha": "other", "head": {"sha": "h1"}},
            {"number": 2, "merged_at": None, "merge_commit_sha": "sha-x", "head": {"sha": "h2"}},
            {"number": 3, "merged_at": "2026-11-29T00:00:00Z", "merge_commit_sha": "sha-x", "head": {"sha": "h3"}},
        ]

        class FakeResponse:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

        with mock.patch.object(eg.urllib.request, "urlopen", return_value=FakeResponse()), \
                mock.patch.object(eg.json, "load", return_value=pulls):
            self.assertEqual(eg.merged_pull_request_head("example/repo", "sha-x", "t"), (3, "h3"))


class ExemptAuthorTests(RepoFixture):
    """exempt_authors (PRG-D6): a listed author is not held to a check; any other author is."""

    check = {"id": "dco", "type": "check_run", "names": ["DCO"], "from_merged_pull_request": True,
             "exempt_authors": ["dependabot[bot]"]}
    env = {"GITHUB_TOKEN": "t", "GITHUB_REPOSITORY": "example/repo"}

    def event_file(self, author):
        path = self.root / "event.json"
        path.write_text(json.dumps({"pull_request": {"user": {"login": author}}}), encoding="utf-8")
        return str(path)

    def run_check(self, env_extra, event="pull_request", runs=None, merged=None):
        env = dict(self.env, **env_extra)
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(eg, "merged_pull_request", return_value=merged), \
                mock.patch.object(eg, "github_check_runs", return_value=runs or {}) as reads:
            result = eg.check_check_runs(dict(self.check, wait_s=0), self.ctx(event=event))
        return result, reads

    def test_exempt_author_on_a_pull_request_is_not_applicable(self):
        result, reads = self.run_check({"GITHUB_EVENT_PATH": self.event_file("dependabot[bot]")},
                                       runs={"DCO": "skipped"})
        self.assertEqual(result.status, eg.NOT_APPLICABLE)
        self.assertEqual(result.evidence["exempt_author"], "dependabot[bot]")
        reads.assert_not_called()

    def test_human_author_on_a_pull_request_must_still_pass(self):
        result, _ = self.run_check({"GITHUB_EVENT_PATH": self.event_file("pavancharak")},
                                   runs={"DCO": "skipped"})
        self.assertEqual(result.status, eg.FAIL)

    def test_human_author_with_a_passing_dco_passes(self):
        result, _ = self.run_check({"GITHUB_EVENT_PATH": self.event_file("pavancharak")},
                                   runs={"DCO": "success"})
        self.assertEqual(result.status, eg.PASS)

    def test_unreadable_event_payload_is_not_exempt(self):
        result, _ = self.run_check({"GITHUB_EVENT_PATH": str(self.root / "missing.json")},
                                   runs={"DCO": "skipped"})
        self.assertEqual(result.status, eg.FAIL)

    def test_no_event_path_is_not_exempt(self):
        result, _ = self.run_check({}, runs={"DCO": "skipped"})
        self.assertEqual(result.status, eg.FAIL)

    def test_push_run_reads_the_author_of_the_merged_pull_request(self):
        merged = {"number": 830, "merge_commit_sha": "abc123", "merged_at": "2026-11-29T00:00:00Z",
                  "head": {"sha": "pr-head"}, "user": {"login": "dependabot[bot]"}}
        result, reads = self.run_check({}, event="push", merged=merged)
        self.assertEqual(result.status, eg.NOT_APPLICABLE)
        self.assertEqual(result.evidence["exempt_author"], "dependabot[bot]")
        reads.assert_not_called()

    def test_push_run_with_a_human_author_still_reads_the_dco_check(self):
        merged = {"number": 831, "merge_commit_sha": "abc123", "merged_at": "2026-11-29T00:00:00Z",
                  "head": {"sha": "pr-head"}, "user": {"login": "pavancharak"}}
        result, reads = self.run_check({}, event="push", merged=merged, runs={"DCO": "success"})
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(reads.call_args.args[1], "pr-head")

    def test_push_run_without_a_merged_pull_request_fails(self):
        result, _ = self.run_check({}, event="push", merged=None)
        self.assertEqual(result.status, eg.FAIL)


class FileAndConfigTests(RepoFixture):
    def test_file_exists(self):
        check = {"id": "f", "type": "file_exists", "path": "package.json"}
        self.assertEqual(eg.check_file_exists(check, self.ctx()).status, eg.PASS)
        self.assertEqual(eg.check_file_exists({"id": "f", "type": "file_exists", "path": "nope"}, self.ctx()).status, eg.FAIL)

    def test_env_keys_documented(self):
        check = {"id": "e", "type": "env_keys_documented"}
        self.assertEqual(eg.check_env_keys_documented(check, self.ctx()).status, eg.PASS)
        policy = base_policy(required_env_keys=["DATABASE_URL", "MISSING_KEY"])
        result = eg.check_env_keys_documented(check, self.ctx(policy=policy))
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("MISSING_KEY", result.detail)

    def test_commented_example_key_counts_as_documented(self):
        self.assertIn("PARMANA_DATABASE_CA_FILE", eg._env_keys(self.root / ".env.example"))


class LicenceTests(RepoFixture):
    def write_installed(self, packages):
        """Write node_modules/.package-lock.json, the tree npm actually installed."""
        (self.root / "node_modules").mkdir(exist_ok=True)
        (self.root / "node_modules" / ".package-lock.json").write_text(json.dumps({"packages": packages}))

    def install(self, path, licence):
        pkg = self.root / path
        pkg.mkdir(parents=True, exist_ok=True)
        (pkg / "package.json").write_text(json.dumps({"name": path, "license": licence}))

    def run_check(self):
        return eg.check_licence_policy({"id": "l", "type": "licence_policy"}, self.ctx())

    def test_permitted_licences_pass_and_dev_packages_are_ignored(self):
        self.write_installed({"node_modules/a": {}, "node_modules/devonly": {"dev": True}})
        self.install("node_modules/a", "MIT")
        self.install("node_modules/devonly", "AGPL-3.0")
        result = self.run_check()
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(result.evidence["production_packages_checked"], 1)

    def test_denied_licence_fails(self):
        self.write_installed({"node_modules/bad": {}})
        self.install("node_modules/bad", "AGPL-3.0")
        self.assertEqual(self.run_check().status, eg.FAIL)

    def test_denied_licence_inside_an_or_expression_fails(self):
        self.write_installed({"node_modules/dual": {}})
        self.install("node_modules/dual", "(MIT OR AGPL-3.0)")
        self.assertEqual(self.run_check().status, eg.FAIL)

    def test_missing_installed_tree_fails_closed(self):
        result = self.run_check()
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("npm ci", result.detail)

    def test_installed_package_without_package_json_fails(self):
        self.write_installed({"node_modules/broken": {}})
        result = self.run_check()
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("package.json is missing", result.evidence["problems"][0])

    def test_declared_but_not_installed_package_is_out_of_scope(self):
        (self.root / "package-lock.json").write_text(json.dumps({"packages": {
            "node_modules/musl-only": {"optional": True, "os": ["linux"]}}}))
        self.write_installed({"node_modules/a": {}})
        self.install("node_modules/a", "MIT")
        result = self.run_check()
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(result.evidence["declared_but_not_installed"], 1)


class PlatformOptionalTests(RepoFixture):
    LINUX_X64 = {"os": "linux", "cpu": "x64", "libc": "glibc"}

    def write_installed(self, packages):
        (self.root / "node_modules").mkdir(exist_ok=True)
        (self.root / "node_modules" / ".package-lock.json").write_text(json.dumps({"packages": packages}))

    def install(self, path, licence):
        pkg = self.root / path
        pkg.mkdir(parents=True, exist_ok=True)
        (pkg / "package.json").write_text(json.dumps({"name": path, "license": licence}))

    def run_check(self, here=None):
        ctx = self.ctx()
        ctx["platform"] = here or self.LINUX_X64
        return eg.check_licence_policy({"id": "l", "type": "licence_policy"}, ctx)

    def test_optional_build_for_another_os_is_not_in_scope(self):
        self.write_installed({
            "node_modules/a": {},
            "node_modules/@esbuild/win32-x64": {"optional": True, "os": ["win32"], "cpu": ["x64"]},
        })
        self.install("node_modules/a", "MIT")
        result = self.run_check()
        self.assertEqual(result.status, eg.PASS)
        self.assertEqual(result.evidence["platform_optional_skipped"], 1)

    def test_optional_build_for_this_platform_is_still_checked(self):
        self.write_installed({"node_modules/@esbuild/linux-x64": {"optional": True, "os": ["linux"], "cpu": ["x64"]}})
        self.assertEqual(self.run_check().status, eg.FAIL)  # matching optional package with no package.json

    def test_required_package_for_another_os_is_still_checked(self):
        self.write_installed({"node_modules/needed": {"os": ["win32"]}})
        self.assertEqual(self.run_check().status, eg.FAIL)

    def test_musl_only_build_is_skipped_on_glibc(self):
        self.write_installed({"node_modules/lightningcss-linux-x64-musl": {
            "optional": True, "os": ["linux"], "cpu": ["x64"], "libc": ["musl"]}})
        self.assertEqual(self.run_check().status, eg.PASS)

    def test_negated_os_list_excludes_the_current_os(self):
        self.write_installed({"node_modules/not-linux": {"optional": True, "os": ["!linux"]}})
        self.assertEqual(self.run_check().evidence["platform_optional_skipped"], 1)

    def test_unknown_platform_never_excludes(self):
        self.write_installed({"node_modules/x": {"optional": True, "os": ["win32"]}})
        self.assertEqual(self.run_check({"os": None, "cpu": None, "libc": None}).status, eg.FAIL)

    def test_denied_licence_is_still_caught_on_this_platform(self):
        self.write_installed({"node_modules/bad": {"optional": True, "os": ["linux"]}})
        self.install("node_modules/bad", "AGPL-3.0")
        self.assertEqual(self.run_check().status, eg.FAIL)


class TestDatabaseVariableTests(unittest.TestCase):
    def test_unset_test_database_fails_before_running_the_command(self):
        check = {"id": "G2.x", "argv": ["npm", "test"], "needs_test_database": True}
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(eg.subprocess, "run") as run:
            result = eg.run_command(check, Path("."))
        self.assertEqual(result.status, eg.FAIL)
        self.assertIn("TEST_DATABASE_URL is not set", result.detail)
        run.assert_not_called()

    def test_command_gets_the_one_url_under_both_names(self):
        check = {"id": "G2.x", "argv": ["npm", "run", "db:migrate", "--", "status"], "needs_test_database": True}
        url = "postgresql://u:p@127.0.0.1:54329/parmana"
        done = mock.Mock(returncode=0, stdout="ok", stderr="")
        with mock.patch.dict(os.environ, {"TEST_DATABASE_URL": url}, clear=True), \
                mock.patch.object(eg.subprocess, "run", return_value=done) as run:
            result = eg.run_command(check, Path("."))
        self.assertEqual(result.status, eg.PASS)
        env = run.call_args.kwargs["env"]
        self.assertEqual(env["DATABASE_URL"], url)
        self.assertEqual(env["TEST_DATABASE_URL"], url)

    def test_checks_without_the_flag_get_no_database_variable(self):
        check = {"id": "G1.lint", "argv": ["npm", "run", "lint"]}
        done = mock.Mock(returncode=0, stdout="", stderr="")
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(eg.subprocess, "run", return_value=done) as run:
            eg.run_command(check, Path("."))
        self.assertNotIn("DATABASE_URL", run.call_args.kwargs["env"])

    def test_policy_marks_both_database_checks(self):
        policy = json.loads((Path(__file__).resolve().parents[1] / "policies" / "readiness-policy.json").read_text())
        g2 = next(g for g in policy["gates"] if g["id"] == "G2")
        flagged = {c["id"] for c in g2["checks"] if c.get("needs_test_database")}
        self.assertEqual(flagged, {"G2.unit-and-integration", "G2.migrations-applied"})


class RepositoryHygieneTests(RepoFixture):
    def test_tracked_real_env_file_fails(self):
        with mock.patch.object(eg.subprocess, "run") as run:
            run.return_value.stdout = "src/app.ts\n.env\n.env.example\n"
            check = {"id": "g", "type": "no_tracked_files", "patterns": [".env"], "allow": [".env.example"]}
            result = eg.check_no_tracked_files(check, self.ctx())
        self.assertEqual(result.status, eg.FAIL)
        self.assertEqual(result.evidence["files"], [".env"])

    def test_example_env_file_is_allowed(self):
        with mock.patch.object(eg.subprocess, "run") as run:
            run.return_value.stdout = ".env.example\n"
            check = {"id": "g", "type": "no_tracked_files", "patterns": [".env"], "allow": [".env.example"]}
            self.assertEqual(eg.check_no_tracked_files(check, self.ctx()).status, eg.PASS)

    def test_changelog_needs_version_heading(self):
        check = {"id": "c", "type": "changelog_has_version"}
        self.assertEqual(eg.check_changelog(check, self.ctx()).status, eg.FAIL)  # no file
        (self.root / "CHANGELOG.md").write_text("## [1.2.30] - 2026-01-01\n")
        self.assertEqual(eg.check_changelog(check, self.ctx()).status, eg.FAIL)  # prefix of another version
        (self.root / "CHANGELOG.md").write_text("## [1.2.3] - 2026-01-01\n")
        self.assertEqual(eg.check_changelog(check, self.ctx()).status, eg.PASS)


class ManualRecordTests(RepoFixture):
    def setUp(self):
        super().setUp()
        (self.root / "production-readiness" / "evidence" / "manual").mkdir(parents=True)
        self.check = {"id": "m", "type": "manual", "record": "deployment-verification"}

    def write(self, **fields):
        record = {"record": "deployment-verification", "approver": "Owner", "approved_on": "2026-01-01",
                  "expires_on": "2099-01-01", "release_version": "1.2.3"}
        record.update(fields)
        (self.root / "production-readiness" / "evidence" / "manual" / "deployment-verification.json").write_text(json.dumps(record))

    def test_missing_record_fails(self):
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.FAIL)

    def test_valid_record_passes(self):
        self.write()
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.PASS)

    def test_expired_record_fails(self):
        self.write(expires_on="2000-01-01")
        self.assertIn("expired", eg.check_manual(self.check, self.ctx()).detail)

    def test_missing_approver_fails(self):
        self.write(approver="  ")
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.FAIL)

    def test_record_name_must_match_policy(self):
        self.write(record="backup-recovery-drill")
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.FAIL)

    def test_record_for_another_version_fails(self):
        self.write(release_version="0.0.1")
        self.assertIn("not '1.2.3'", eg.check_manual(self.check, self.ctx()).detail)

    def test_record_for_this_version_passes(self):
        self.write(release_version="1.2.3")
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.PASS)

    def test_future_approval_date_fails(self):
        self.write(approved_on="2999-01-01")
        self.assertEqual(eg.check_manual(self.check, self.ctx()).status, eg.FAIL)


class EventScopeTests(RepoFixture):
    def gate(self, checks):
        return base_policy(gates=[{"id": "G1", "name": "A", "checks": checks}])

    def test_check_outside_its_event_is_not_applicable_and_gate_still_passes(self):
        policy = self.gate([
            {"id": "ok", "type": "file_exists", "path": "package.json"},
            {"id": "release-only", "type": "file_exists", "path": "missing", "run_on": ["release"]},
        ])
        report = eg.evaluate(policy, self.root, "abc", None, False, event="pull_request")
        statuses = {c["id"]: c["status"] for c in report["gates"][0]["checks"]}
        self.assertEqual(statuses, {"ok": eg.PASS, "release-only": eg.NOT_APPLICABLE})
        self.assertEqual(report["gates"][0]["status"], eg.PASS)
        self.assertEqual(report["overall"], eg.PASS)

    def test_check_runs_on_its_own_event(self):
        policy = self.gate([{"id": "release-only", "type": "file_exists", "path": "missing", "run_on": ["release"]}])
        report = eg.evaluate(policy, self.root, "abc", None, False, event="release")
        self.assertEqual(report["gates"][0]["checks"][0]["status"], eg.FAIL)

    def test_gate_with_nothing_applicable_fails(self):
        policy = self.gate([{"id": "release-only", "type": "file_exists", "path": "package.json", "run_on": ["release"]}])
        report = eg.evaluate(policy, self.root, "abc", None, False, event="pull_request")
        self.assertEqual(report["gates"][0]["status"], eg.FAIL)
        self.assertEqual(report["overall"], eg.FAIL)

    def test_failing_applicable_check_still_fails_the_gate(self):
        policy = self.gate([
            {"id": "ok", "type": "file_exists", "path": "package.json"},
            {"id": "bad", "type": "file_exists", "path": "missing"},
            {"id": "release-only", "type": "file_exists", "path": "package.json", "run_on": ["release"]},
        ])
        report = eg.evaluate(policy, self.root, "abc", None, False, event="pull_request")
        self.assertEqual(report["gates"][0]["status"], eg.FAIL)


class EvaluationTests(RepoFixture):
    def test_gate_passes_only_when_all_checks_pass(self):
        policy = base_policy(gates=[{"id": "G1", "name": "Q", "checks": [
            {"id": "ok", "type": "file_exists", "path": "package.json"},
            {"id": "bad", "type": "file_exists", "path": "missing"},
        ]}])
        report = eg.evaluate(policy, self.root, "abc123", None, False)
        self.assertEqual(report["gates"][0]["status"], eg.FAIL)
        self.assertEqual(report["overall"], eg.FAIL)

    def test_all_gates_passing_gives_overall_pass(self):
        policy = base_policy(gates=[
            {"id": "G1", "name": "A", "checks": [{"id": "x", "type": "file_exists", "path": "package.json"}]},
            {"id": "G2", "name": "B", "checks": [{"id": "y", "type": "file_exists", "path": ".env.example"}]},
        ])
        self.assertEqual(eg.evaluate(policy, self.root, "abc", None, False)["overall"], eg.PASS)

    def test_skipped_check_cannot_pass_a_gate(self):
        policy = base_policy(gates=[{"id": "G1", "name": "A", "checks": [
            {"id": "c", "type": "command", "argv": ["python3", "-c", "pass"]}]}])
        report = eg.evaluate(policy, self.root, "abc", None, True)
        self.assertEqual(report["gates"][0]["status"], eg.FAIL)
        self.assertEqual(report["overall"], eg.FAIL)

    def test_unknown_check_type_fails(self):
        policy = base_policy(gates=[{"id": "G1", "name": "A", "checks": [{"id": "x", "type": "telepathy"}]}])
        self.assertEqual(eg.evaluate(policy, self.root, "abc", None, False)["overall"], eg.FAIL)

    def test_unexpected_exception_fails_closed(self):
        policy = base_policy(gates=[{"id": "G1", "name": "A", "checks": [{"id": "x", "type": "file_exists", "path": "package.json"}]}])
        with mock.patch.dict(eg.HANDLERS, {"file_exists": mock.Mock(side_effect=RuntimeError("boom"))}):
            report = eg.evaluate(policy, self.root, "abc", None, False)
        self.assertEqual(report["overall"], eg.FAIL)
        self.assertIn("RuntimeError", report["gates"][0]["checks"][0]["detail"])

    def test_partial_run_can_never_be_overall_pass(self):
        policy = base_policy(gates=[{"id": "G1", "name": "A", "checks": [{"id": "x", "type": "file_exists", "path": "package.json"}]}])
        report = eg.evaluate(policy, self.root, "abc", {"G1"}, False)
        self.assertTrue(report["partial_run"])
        self.assertEqual(report["overall"], eg.FAIL)

    def test_main_exit_code_reflects_verdict(self):
        policy_path = self.root / "policy.json"
        policy_path.write_text(json.dumps(base_policy(gates=[
            {"id": "G1", "name": "A", "checks": [{"id": "x", "type": "file_exists", "path": "nope"}]}])))
        out = self.root / "out"
        self.assertEqual(eg.main(["--policy", str(policy_path), "--repo-root", str(self.root), "--out", str(out)]), 1)
        report = json.loads((out / "report.json").read_text())
        self.assertEqual(report["overall"], eg.FAIL)
        self.assertTrue((out / "report.md").exists())


if __name__ == "__main__":
    unittest.main()
