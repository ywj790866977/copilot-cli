import { rustNotice, replaceChecked } from './branding.mjs';

export function applyUpdateChannels({ config, previous, edit }) {
  edit('codex-rs/tui/src/update_action.rs', text => {
    for (const name of ['@openai/codex', previous.packageName]) {
      if (name !== config.packageName) text = text.replaceAll(name, config.packageName);
    }
    text = text.replaceAll('"' + config.packageName + '"', '"' + config.packageName + '@latest"');
    text = text.replaceAll('UpdateAction::Daemon(source) => ("codex", source.command_args()),', 'UpdateAction::Daemon(source) => ("' + config.command + '", source.command_args()),');
    if (previous.command !== config.command) text = text.replaceAll('UpdateAction::Daemon(source) => ("' + previous.command + '", source.command_args()),', 'UpdateAction::Daemon(source) => ("' + config.command + '", source.command_args()),');
    if (!text.includes('// Independent distribution fallback.')) {
      const start = text.indexOf('            UpdateAction::BrewUpgrade => ("brew",');
      const end = text.indexOf('\n        }\n    }', start);
      if (start < 0 || end < 0) throw Error('Upstream installer update arms changed.');
      text = text.slice(0, start) + `            // Independent distribution fallback.
            UpdateAction::BrewUpgrade
            | UpdateAction::StandaloneUnix
            | UpdateAction::StandaloneWindows => ("${config.command}", &["update"]),` + text.slice(end);
      const testStart = text.indexOf('    #[test]\n    fn standalone_windows_update_command_reruns_latest_installer()');
      const testEnd = text.indexOf('\n}\n\n/// Package source', testStart);
      if (testStart < 0 || testEnd < 0) throw Error('Upstream standalone update tests changed.');
      text = text.slice(0, testStart) + `    #[test]
    fn unsupported_channels_show_independent_distribution_instructions() {
        for action in [
            UpdateAction::BrewUpgrade,
            UpdateAction::StandaloneUnix,
            UpdateAction::StandaloneWindows,
        ] {
            assert_eq!(action.command_args(), ("${config.command}", &["update"][..]));
        }
    }

    #[test]
    fn package_updates_target_the_independent_distribution() {
        for action in [
            UpdateAction::NpmGlobalLatest,
            UpdateAction::BunGlobalLatest,
            UpdateAction::VitePlusGlobalLatest,
            UpdateAction::PnpmGlobalLatest,
        ] {
            assert_eq!(action.command_args().1.last(), Some(&"${config.packageName}@latest"));
        }
    }
` + text.slice(testEnd);
    } else if (previous.command !== config.command) {
      text = text.replaceAll('("' + previous.command + '", &["update"])', '("' + config.command + '", &["update"])');
      text = text.replaceAll('("' + previous.command + '", &["update"][..])', '("' + config.command + '", &["update"][..])');
    }
    text = text.replace('/// Update via `brew upgrade codex`.', '/// Show independent distribution update instructions for Homebrew installations.');
    text = text.replace('/// Update via the standalone Unix installer.', '/// Show independent distribution update instructions for standalone Unix installations.');
    text = text.replace('/// Update via `$env:CODEX_NON_INTERACTIVE=1; irm https://chatgpt.com/codex/install.ps1 | iex`.', '/// Show independent distribution update instructions for standalone Windows installations.');
    text = text.replace('Self::PublicStable => &["app-server", "daemon", "update", "--from-cli"],', 'Self::PublicStable => &["update"],');
    text = replaceChecked(text, 'Self::PublicStable => &["app-server", "daemon", "update"],', 'Self::PublicStable => &["update"],');
    text = text.replace('/// Package source explicitly selected by the user in the daemon menu.', '/// Maintenance action explicitly selected by the user in the daemon menu.');
    return rustNotice(text);
  });
  edit('codex-rs/cli/src/main.rs', text => {
    const anchor = '                    | AppServerDaemonSubcommand::PidUpdateLoop {\n                        check_package_ownership: false,\n                        ..\n                    } => {';
    const packageSignature = '    use anyhow::Context;\n\n    // A replacement server';
    if (!text.includes('const COPILOT_ENABLE_AUTOMATIC_DAEMON_REPLACEMENT')) {
      text = replaceChecked(text, packageSignature, '    use anyhow::Context;\n\n    const COPILOT_ENABLE_AUTOMATIC_DAEMON_REPLACEMENT: bool = false;\n    if !COPILOT_ENABLE_AUTOMATIC_DAEMON_REPLACEMENT {\n        run_update_action(action, /*cli_executable*/ None)?;\n        return Ok(());\n    }\n\n    // A replacement server');
    }
    // Unsupported channels display instructions before any subprocess is launched.
    if (!text.includes('Independent distribution unsupported update channel.')) {
      const anchor = '    println!();\n    let cmd_str = action.command_str();';
      text = replaceChecked(text, anchor, '    // Independent distribution unsupported update channel.\n    if matches!(\n        action,\n        UpdateAction::BrewUpgrade | UpdateAction::StandaloneUnix | UpdateAction::StandaloneWindows\n    ) {\n        println!("Run \x60' + config.command + ' update\x60 for independent distribution update instructions.");\n        return Ok(());\n    }\n' + anchor);
    }
    text = text.replace('Run `${config.command} update`', 'Run `' + config.command + ' update`');
    const oldMessage = 'Upstream daemon downloads are disabled. Use `' + previous.command + ' app-server daemon update --from-cli` to install the running independent distribution.';
    const message = 'Upstream daemon downloads are disabled. Use `' + config.command + ' app-server daemon update --from-cli` to install the running independent distribution.';
    if (!text.includes('const COPILOT_ENABLE_UPSTREAM_DAEMON_UPDATES')) {
      text = replaceChecked(text, anchor, anchor + `
                        const COPILOT_ENABLE_UPSTREAM_DAEMON_UPDATES: bool = false;
                        if !COPILOT_ENABLE_UPSTREAM_DAEMON_UPDATES {
                            if matches!(
                                daemon_cli.subcommand,
                                AppServerDaemonSubcommand::PidUpdateLoop { .. }
                            ) {
                                return Ok(None);
                            }
                            anyhow::bail!(
                                "${message}"
                            );
                        }
`);
    } else if (oldMessage !== message) text = replaceChecked(text, oldMessage, message);
    return rustNotice(text);
  });
  edit('codex-rs/cli/src/doctor/updates.rs', text => {
    const signature = 'pub(super) async fn updates_check(config: &Config) -> DoctorCheck {';
    const message = 'Update with npm install -g ' + config.packageName + '@latest, or install a newer local npm tarball.';
    const oldMessage = 'Update with npm install -g ' + previous.packageName + '@latest, or install a newer local npm tarball.';
    if (!text.includes('const COPILOT_ENABLE_UPSTREAM_UPDATE_PROBES')) {
      text = replaceChecked(text, signature, signature + `
    const COPILOT_ENABLE_UPSTREAM_UPDATE_PROBES: bool = false;
    if !COPILOT_ENABLE_UPSTREAM_UPDATE_PROBES {
        return DoctorCheck::new(
            "updates.status",
            "updates",
            CheckStatus::Ok,
            "independent distribution uses manual updates",
        )
        .details(vec![
            "Upstream update probes are disabled for this distribution.".to_string(),
            "${message}".to_string(),
        ]);
    }
`);
    } else if (message !== oldMessage) text = replaceChecked(text, oldMessage, message);
    for (const name of ['@openai/codex', previous.packageName]) if (name !== config.packageName) text = text.replaceAll(name, config.packageName);
    text = text.replaceAll('brew upgrade --cask codex', 'npm install -g ' + config.packageName + '@latest');
    return rustNotice(text);
  });
  edit('codex-rs/cli/src/daemon_update_tests.rs', text => {
    if (!text.includes('independent_package_update_runs_outside_the_project')) {
      const start = text.indexOf('#[tokio::test]\nasync fn package_update_runs_outside_the_project()');
      const end = text.indexOf('\n#[test]\nfn daemon_handoff_', start);
      if (start < 0 || end < 0) throw Error('Upstream daemon package update test changed.');
      text = text.slice(0, start) + `#[tokio::test]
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
        "#!/bin/sh\\npwd -P > \\"$0.cwd\\"\\nprintf '%s\\\\n' \\"$@\\" > \\"$0.args\\"\\n",
    )?;
    let mut command = assert_cmd::Command::new(std::env::current_exe()?);
    command
        .args(["--exact", "daemon_update_tests::independent_package_update_runs_outside_the_project"])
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
        "add\\n-g\\n${config.packageName}@latest\\n"
    );
    Ok(())
}
` + text.slice(end);
      for (const line of [
        'use codex_exec_server::CODEX_EXEC_SERVER_URL_ENV_VAR;\n',
        'use codex_login::CODEX_ACCESS_TOKEN_ENV_VAR;\n',
        'use codex_protocol::shell_environment::OPENAI_FEDERATION_RULE_ID_ENV_VAR;\n',
        'use predicates::str::contains;\n',
      ]) text = text.replace(line, '');
    }
    text = text.replace('"app-server\\ndaemon\\nupdate\\n--from-cli\\n",', '"update\\n",');
    text = text.replace('"app-server\\ndaemon\\nupdate\\n",', '"update\\n",');
    for (const name of ['@openai/codex', previous.packageName]) if (name !== config.packageName) text = text.replaceAll(name, config.packageName);
    return rustNotice(text);
  });

}
