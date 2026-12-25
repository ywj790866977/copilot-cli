// Modified for the independent Copilot CLI distribution. See README.fork.md.
#![cfg(test)]

use super::*;
use codex_tui::DaemonUpdateSource;
use pretty_assertions::assert_eq;
use std::os::unix::fs::PermissionsExt;

#[tokio::test]
async fn independent_package_update_runs_outside_the_project() -> anyhow::Result<()> {
    const CHILD: &str = "COPILOT_TEST_PACKAGE_UPDATE_CHILD";
    if std::env::var_os(CHILD).is_some() {
        return update_cli_and_daemon(
            UpdateAction::PnpmGlobalLatest,
            &CliConfigOverrides::default(),
        )
        .await;
    }
    let project = tempfile::tempdir()?;
    let bin = tempfile::tempdir()?;
    codex_utils_cargo_bin::write_executable(
        &bin.path().join("pnpm"),
        "#!/bin/sh\npwd -P > \"$0.cwd\"\nprintf '%s\\n' \"$@\" > \"$0.args\"\n",
    )?;
    let mut command = assert_cmd::Command::new(std::env::current_exe()?);
    command
        .args([
            "--exact",
            "daemon_update_tests::independent_package_update_runs_outside_the_project",
        ])
        .current_dir(project.path())
        .env_clear()
        .env("CODEX_HOME", project.path().join("missing"))
        .env("TMPDIR", project.path())
        .env("PATH", bin.path())
        .env(CHILD, "1")
        .arg("--nocapture");
    command.assert().success();
    let cwd = std::fs::read_to_string(bin.path().join("pnpm.cwd"))?;
    assert!(!std::path::Path::new(cwd.trim_end()).starts_with(project.path().canonicalize()?));
    assert_eq!(
        std::fs::read_to_string(bin.path().join("pnpm.args"))?,
        "add\n-g\n@ywj790866977/copilot-cli@latest\n"
    );
    Ok(())
}

#[test]
fn daemon_handoff_uses_selected_executable_and_propagates_failure() -> anyhow::Result<()> {
    let dir = tempfile::tempdir()?;
    let executable = dir.path().join("launching CLI");
    let receipt = dir.path().join("launching CLI.args");
    codex_utils_cargo_bin::write_executable(
        &executable,
        "#!/bin/sh\nprintf '%s\\n' \"$@\" > \"$0.args\"\n",
    )?;
    std::fs::set_permissions(&executable, std::fs::Permissions::from_mode(/*mode*/ 0o700))?;
    for (source, expected) in [
        (DaemonUpdateSource::PublicStable, "update\n"),
        (
            DaemonUpdateSource::ThisCli,
            "app-server\ndaemon\nupdate\n--from-cli\n--yes\n",
        ),
    ] {
        run_update_action(UpdateAction::Daemon(source), Some(&executable))?;
        assert_eq!(std::fs::read_to_string(&receipt)?, expected);
    }
    codex_utils_cargo_bin::write_executable(&executable, "#!/bin/sh\nexit 7\n")?;
    let error = run_update_action(
        UpdateAction::Daemon(DaemonUpdateSource::ThisCli),
        Some(&executable),
    )
    .unwrap_err();
    assert!(error.to_string().contains("Daemon update failed"));
    Ok(())
}
