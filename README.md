# Power Apps code app deployment with GitHub Actions

This React, TypeScript and Vite app tests Dataverse permissions and API serialization in the Power Apps player. The [deployment workflow](.github/workflows/deploy.yml) builds the app and publishes it to an existing Power Apps code app.

**Every push to `master` publishes an update.** You can also deploy manually from `master`. A manual run publishes the selected commit to the configured app.

- **Running an existing app locally?** Follow [Local setup](#local-setup). You only need your maker account and the two target IDs.
- **Setting up your own deployment?** Complete steps 1–5 below in your own tenant and GitHub repository.
- **Maintaining an existing deployment?** See [Verify a deployment](#verify-a-deployment) and [Rotate the client secret](#rotate-the-client-secret).

## Local setup

Clone the repository and open its root folder in PowerShell 7. The examples use Git, Node.js 24 and npm. The [workflow](.github/workflows/deploy.yml) installs Power Apps CLI 1.5.0 globally. Use the same version for the `pa` commands in this guide.

```powershell
npm ci
npm install --global @microsoft/power-apps-cli@1.5.0
pa --version

if (!(Test-Path power.config.json)) {
    Copy-Item power.config.template.json power.config.json
}
```

Edit the local `power.config.json`. Set `environmentId` and `appId` using [step 1](#1-identify-the-power-apps-target). Leave the other settings, including Dataverse references, in place. Git ignores this file. To share connection changes, update [power.config.template.json](power.config.template.json) and keep both IDs blank there.

```powershell
pa auth login
pa auth status
npm run dev
```

Use the **Local Play** link in the browser profile signed in to the correct tenant. The player supplies the app context. If you need to build the link yourself, substitute your environment ID and the port printed by Vite in both URLs.

```text
https://apps.powerapps.com/play/e/<environmentId>/a/local?_localAppUrl=http://localhost:<port>/&_localConnectionUrl=http://localhost:<port>/__vite_powerapps_plugin__/power.config.json
```

Run `npm run build` for a local production build. It checks TypeScript and writes to `dist/`.

## 1. Identify the Power Apps target

Use a Power Platform environment with Dataverse. An admin can turn on **Enable code apps** in the [Power Platform admin center](https://admin.powerplatform.microsoft.com/) under **Manage → Environments → your environment → Settings → Product → Features → Power Apps code apps**.

| Value | Where to find it | Where it goes |
| --- | --- | --- |
| Environment ID | Open the environment in the admin center and copy **Environment ID**. Keep the `Default-` prefix if present. | `environmentId` and `PA_ENVIRONMENT_ID` |
| Power Apps app ID | In [Power Apps](https://make.powerapps.com/), select that environment, then **Apps → your code app → Details → App ID**. | `appId` and `PA_APP_ID` |

**If the app already exists**, use its IDs in the local config. Confirm that the selected app and environment belong together before sharing or publishing.

**For a new app**, a maker must publish it once before GitHub Actions can update it. Set `environmentId`, choose an `appDisplayName`, and leave `appId` empty for this first publish only. Check the maker account and environment before running these commands.

```powershell
pa auth status
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
pa app push
```

Open the returned app link. Confirm that the new app ID in Power Apps matches the one saved in `power.config.json`. Use that ID for all subsequent updates.

## 2. Register the deployment identity in Microsoft Entra

The app registration identifies the automation that publishes your code. The **enterprise application** is its service principal in your tenant. The Power Apps code app from step 1 is the deployment target.

Use an account allowed to register applications in the environment's tenant. Reuse the existing dedicated registration if you already have one. Choose either the portal or CLI path.

### Option A — Microsoft Entra admin center

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/) and verify the directory in the account menu.
2. Go to **Entra ID → App registrations → New registration**.
3. Enter a descriptive name such as `codeapps-experiment-github`. Choose **Accounts in this organizational directory only**. Leave the redirect URI blank because the deployment signs in without a browser. Select **Register**.
4. On **Overview**, copy the **Application (client) ID** and **Directory (tenant) ID**.
5. Under **Enterprise applications → All applications**, find the same application by client ID. Copy its **Object ID** for step 4. The **Object ID** on the app registration belongs to a different object.
6. Return to **App registrations → your registration → Certificates & secrets → Client secrets → New client secret**. Give it a description, choose an expiration allowed by your organization, and select **Add**.
7. Copy the **Value** immediately into the `PA_CLIENT_SECRET` repository secret in [step 5](#5-configure-github-actions). The **Secret ID** cannot authenticate the workflow. Record the expiration date separately.

### Option B — Azure CLI and GitHub CLI

Use [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli) (`az`) and [GitHub CLI](https://cli.github.com/) (`gh`). The following PowerShell commands create a new single-tenant registration and service principal. Skip creation if you already used option A.

```powershell
$tenantId = Read-Host 'Directory (tenant) ID'
$repo = Read-Host 'GitHub owner/repository'
az login --tenant $tenantId --allow-no-subscriptions --output none
if ($LASTEXITCODE -ne 0) { throw 'Azure sign-in failed' }
gh auth status
if ($LASTEXITCODE -ne 0) { throw 'Run gh auth login first' }
gh repo view $repo --json nameWithOwner,visibility
if ($LASTEXITCODE -ne 0) { throw 'Check your GitHub repository' }

$clientId = az ad app create --display-name 'codeapps-experiment-github' --sign-in-audience AzureADMyOrg --query appId -o tsv
if ($LASTEXITCODE -ne 0 -or !$clientId) { throw 'Registration failed' }
$spObjectId = az ad sp create --id $clientId --query id -o tsv
if ($LASTEXITCODE -ne 0 -or !$spObjectId) { throw 'Check the enterprise application' }
```

Check the repository name printed above. In the same PowerShell session, create a credential and send its value directly to GitHub. The `--append` flag preserves existing credentials. Choose an expiration that complies with your tenant policy.

```powershell
$credential = az ad app credential reset --id $clientId --append --display-name 'GitHub Actions' --years 1 --only-show-errors -o json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$credential.password) { throw 'Credential creation failed' }
try {
    $credential.password | gh secret set PA_CLIENT_SECRET --repo $repo
    if ($LASTEXITCODE -ne 0) { throw 'GitHub secret update failed' }
} finally {
    Remove-Variable credential
}
$clientId | gh secret set PA_CLIENT_ID --repo $repo
$tenantId | gh secret set PA_TENANT_ID --repo $repo
```

These commands set three of the five repository secrets. Keep the session open to use `$clientId`, `$spObjectId` and `$repo` in the steps below. If a new registration takes time to appear, check **Enterprise applications** before retrying creation.

## 3. Give the identity access to the environment

A Power Platform administrator links the Entra registration to a Dataverse **application user**. This repository's deployment was tested with the **Environment Maker** role. That role can create other resources in the environment, so review its scope before using it in a shared environment.

1. In the [Power Platform admin center](https://admin.powerplatform.microsoft.com/), open **Manage → Environments** and select the environment from step 1.
2. Go to **Settings → Users + permissions → Application users**. Check for an existing user with the same **Application ID**. If present, verify its roles.
3. Otherwise, select **New app user → Add an app**. Search for the **Application (client) ID** from step 2, select the registration and choose **Add**.
4. Select the appropriate business unit and enter the contact email requested by the form.
5. Edit **Security roles**, select **Environment Maker**, save the role assignment and select **Create**. Confirm that the user appears in the list with the expected application ID and role.

Alternatively, an admin signed in with the [Power Platform CLI](https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/admin#pac-admin-assign-user) (`pac`) can assign the application user from PowerShell. This is a separate CLI from `pa`.

```powershell
pac auth list
$config = Get-Content -Raw power.config.json | ConvertFrom-Json
$clientId = Read-Host 'Application (client) ID'
pac admin assign-user --environment $config.environmentId --user $clientId --application-user --role 'Environment Maker'
```

## 4. Grant edit access to the published app

An app maker with sharing rights must do this once from the project directory. Environment access alone does not allow the service principal to update an existing app.

Use a local shell with `CI` and `PA_CLI_USE_SP_AUTH` unset. Sign in as the maker, then supply the **enterprise application Object ID** from step 2.

```powershell
pa auth login
pa auth status
$spObjectId = Read-Host 'Enterprise application Object ID'
pa app share --principal $spObjectId --access edit
```

If you have already set `$spObjectId` in option B, omit the `Read-Host` line. You can also look up the ID with `az ad sp show --id $clientId --query id -o tsv`. Check that the response grants `CanEdit` on the intended app. Keep this sharing operation outside the recurring workflow.

## 5. Configure GitHub Actions

In the repository that will deploy the app, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Add the missing entries below. Use repository secrets because the workflow does not select a GitHub environment.

| Repository secret | Value | Used for |
| --- | --- | --- |
| `PA_APP_ID` | Published Power Apps app ID | `power.config.json` → `appId` |
| `PA_ENVIRONMENT_ID` | Power Platform environment ID | `power.config.json` → `environmentId` |
| `PA_CLIENT_ID` | Entra Application (client) ID | `PA_CLI_SP_CLIENT_ID` |
| `PA_TENANT_ID` | Entra Directory (tenant) ID | `PA_CLI_SP_TENANT_ID` |
| `PA_CLIENT_SECRET` | Entra client secret **Value** | `PA_CLI_SP_CLIENT_SECRET` |

If you used the CLI in step 2, set the remaining two secrets from the verified local config and check the names.

```powershell
$config = Get-Content -Raw power.config.json | ConvertFrom-Json
if (!$config.appId -or !$config.environmentId) { throw 'Complete step 1 first' }
$config.appId | gh secret set PA_APP_ID --repo $repo
$config.environmentId | gh secret set PA_ENVIRONMENT_ID --repo $repo
gh secret list --repo $repo
```

Review the destination before running the workflow. It checks both IDs for valid format, but a valid ID can still point to the wrong target. If you change environments, verify the app ID, application user, app sharing and Dataverse references together.

## Verify a deployment

1. Open **Actions → Deploy codeapps-explore → Run workflow**, select `master` and run it. This publishes a real update. For a build-only check, use `npm run build` locally.
2. Confirm **Configure Power Apps deployment target** succeeds. The Windows runner generates `power.config.json` from the template before building.
3. Check **Build code app** and **Publish code app**. Only the publish step receives the service principal credentials. It sets `PA_CLI_USE_SP_AUTH=true` and runs `pa app push --non-interactive`.
4. In Power Apps, select the target environment and open **Apps → your code app → Details**. Check the app ID and modified time, then use **Play** to verify the change. The URL in GitHub logs may contain masked IDs.

**Public repository precautions.** Review changes to `master`, especially workflows and build dependencies. Keep the client secret out of source files, issue reports, screenshots and logs. The optional direct Dataverse `WhoAmI` experiment reads `VITE_DATAVERSE_ACCESS_TOKEN`. Leave it unset for deployments. [Vite bundles client-side variables](https://vite.dev/guide/env-and-mode#env-variables) into the JavaScript served to users. App users still need their own Dataverse permissions.

## Rotate the client secret

1. Add a second client secret on the same Entra app registration before the current one expires. Keep the existing credential active during the change.
2. Update `PA_CLIENT_SECRET` in the deploying repository with the new **Value**. Leave the four IDs unchanged.
3. Start a new run from `master` and verify the publish in Power Apps. Once it succeeds, remove the superseded credential in Entra and record the new expiration.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Target configuration fails | Check both target secrets for blanks, extra quotes, whitespace or all-zero GUIDs. Use the environment ID, including any `Default-` prefix, instead of the Dataverse URL. |
| Sign-in fails with `AADSTS7000215` or `AADSTS7000222` | Confirm the client ID and tenant belong together. Check the secret value and expiration. Rotate it if necessary. |
| Publish returns a permissions error | Verify the application user in the target environment and the edit grant on that specific app. Use the enterprise application Object ID in step 4. |
| The manual run skips the deployment job | Select `master`. The job has a branch guard even for manual runs. |
| The player opens but a Dataverse call fails | Check the signed-in user's Dataverse roles and the app's data references. The direct Web API experiment has separate authentication requirements. |
| Local Play is blank or cannot connect | Use the signed-in tenant profile and check both local URLs against the port printed by Vite. |

## References

- [Microsoft Learn — Enable Power Apps code apps](https://learn.microsoft.com/en-us/power-apps/developer/code-apps/overview)
- [Microsoft Learn — Register an Entra application](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) and [manage credentials](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials)
- [Microsoft Learn — Manage Power Platform application users](https://learn.microsoft.com/en-us/power-platform/admin/manage-application-users)
- [Microsoft Learn — Publish a code app with a service principal](https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/use-service-principal)
- [GitHub Docs — Using secrets in GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
- [Dataverse API serialization notes for this app](DATAVERSE_API_SERIALIZATION_BUGS.md)
