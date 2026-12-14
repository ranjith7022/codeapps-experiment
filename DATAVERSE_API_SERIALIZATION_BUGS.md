# Dataverse API serialization bugs in code apps

## Related upstream issue

- GitHub: [microsoft/PowerAppsCodeApps#395](https://github.com/microsoft/PowerAppsCodeApps/issues/395)
  - **Closed as completed on 2026-07-15** with label `Fix rolling out`.
  - Microsoft confirmed the fix is available in `@microsoft/power-apps` **1.2.7**.
- Affected package: `@microsoft/power-apps` 1.2.5 / `@microsoft/power-apps-cli` 0.12.3
- Verified package: `@microsoft/power-apps` 1.2.7 / `@microsoft/power-apps-cli` 0.13.0

## Verification summary (2026-07-15)

The upstream fix is **real and shipped in 1.2.7**, but it is **not applied automatically** by `refresh-data-source`.

What changed in 1.2.7:

- The runtime `toODataLiteral(value, type, format)` now recognizes `format` hints and emits the correct OData literal:
  - `format: "guid"` → bare GUID
  - `format: "datetimeoffset"` / `date` → bare ISO-8601 literal
  - `format: "binary"` → `binary'<base64>'`
  - `format: "duration"` → `duration'<ISO-8601 duration>'`
  - `type: "array"` → JSON array literal
- All function parameters are emitted via **OData parameter aliases** (`FunctionName(p1=@p1,p2=@p2)?@p1=v1&@p2=v2`) and **URL-encoded in one place**. This also removes the old 260-character OData segment limit for large binary payloads.
- `add-dataverse-api` now writes `format` into the generated `.power/schemas/dataverse/*.Schema.json` files, and the `dataSourcesInfo.ts` generator preserves `format` into the runtime schema.
- `add-dataverse-api` for `QuerySchedule` no longer hard-fails with a 404 when it sees `mscrm.TimeCode`; it now skips the non-entity type and still generates the schema/service.

What is **not** fixed:

- **`refresh-data-source` does not regenerate `.power/schemas/dataverse/*.Schema.json`.** It only rebuilds `dataSourcesInfo.ts` from the existing schema files. After upgrading to 1.2.7 you must re-run `npx power-apps add-dataverse-api --api-name <Name>` for each affected API to get the new `format` fields. Until you do, `dataSourcesInfo.ts` reverts to the old buggy `type: "string"` entries.
- **`Collection(mscrm.*)` enum collections** (e.g. `QuerySchedule(TimeCodes: Collection(mscrm.TimeCode))`) are still not serialized correctly. The runtime emits a JSON array (`["mscrm.TimeCode'Available'"]`) instead of the OData enum collection literal (`[mscrm.TimeCode'Available']`). This remains a manual workaround / future fix.

## Verification summary (2026-08-21) — SDK 1.3.0 / CLI 1.0.0 GA

Packages under test: `@microsoft/power-apps` **1.3.0**, `@microsoft/power-apps-cli` **1.0.0** (`pa` CLI; the legacy `power-apps` command was removed in this release). Host player v3.26083.3. The `.power/schemas/dataverse/*.Schema.json` files regenerated with 1.2.7 were reused unchanged — all `format` hints intact.

Live results in the Power Apps player (local mode):

| Case | API | Result |
|---|---|---|
| `Collection(Edm.String)` | `RetrieveAadUserSetOfPrivilegesByNames` | ✅ success |
| Table metadata | `AccountsService.getMetadata(['Privileges'])` | ✅ success |
| `Edm.DateTimeOffset` | `LocalTimeFromUtcTime` | ✅ inner HTTP 200 |
| `Edm.Binary` (real solution zip) | `RetrieveMissingComponents` | ✅ inner HTTP 200 |
| `Collection(Edm.Guid)` | `RetrieveAadUserSetOfPrivilegesByIds` | ✅ inner HTTP 200 |
| `Collection(mscrm.TimeCode)` | `QuerySchedule` | ⚠️ serialization now accepted; call still fails environmentally (see below) |

### `Collection(mscrm.*)` enum collections in 1.3.0 — status change

- Runtime serialization is **unchanged**: arrays are emitted as JSON via parameter aliases (`TimeCodes=@p4=%5B%22Available%22%5D` → `["Available"]`), not the OData enum collection literal `[mscrm.TimeCode'Available']`. `toODataLiteral(value, type, format)` in the 1.3.0 bundle is identical to 1.2.7's.
- **But Dataverse now accepts that form.** Discriminator experiment (2026-08-21):
  - `TimeCodes = ["Garbage"]` → inner **HTTP 500** `Requested value 'Garbage' was not found.` — an enum-member lookup failure, proving Dataverse parses and validates the JSON array as a `Collection(mscrm.TimeCode)`.
  - `TimeCodes = ["Available"]` → passes enum validation, then fails with inner **HTTP 400** `0x80041102 — entity 'commitment' not found in MetadataCache`, i.e. function execution fails for environmental reasons (scheduling/`commitment` metadata not provisioned in this dev environment), not because of serialization.
- Conclusion: the old serialization rejection (`0x80060888`) is gone. The wire format is no longer the blocker for enum collections; whether `QuerySchedule` fully succeeds depends on the environment having scheduling metadata provisioned.

### New gotcha: failed calls resolve instead of rejecting

The host runtime resolves a failed `$batch` inner response as `{ success: false, error: { message, status, requestId } }` rather than rejecting the promise. A bare try/catch around generated service calls misses these: the harness initially reported "QuerySchedule succeeded" on an inner HTTP 400. `src/pages/home.tsx` now routes every result through `unwrapResult()`, which throws on `success === false`.

### `pa` CLI 1.0.0 notes

- Legacy `power-apps` command removed; noun-verb syntax now: `pa app add dataverse-api`, `pa app refresh data-source [--name <name>]`, etc.
- `pa app refresh data-source` (all sources) refreshed only the tabular source (`accounts`) and rebuilt `dataSourcesInfo.ts` with zero diff — all 8 `format` hints preserved. Function-API `*.Schema.json` files remain untouched by refresh (unchanged behavior), so the regeneration warning below still applies.

### Alternative single-enum tests (2026-08-21) — no scheduling/Field Service tables needed

A fresh full catalog scan (`pa app find-dataverse-api`, 722 operations) confirmed `Collection(mscrm.TimeCode)` on `QuerySchedule` is the **only** true enum-collection parameter exposed by this org's CSDL — there is no Field Service-free substitute for the collection case. The closest substitutes are **single-enum** functions, both read-only metadata calls:

| Function | Enum parameter | Result |
|---|---|---|
| `RetrieveCurrentOrganization` | `AccessType: mscrm.EndpointAccessType` | ✅ HTTP 200 (with workaround below) |
| `RetrieveEntity` | `EntityFilters: mscrm.EntityFilters` | ✅ HTTP 200 (with workaround below) |

**Finding — app-side workaround that closes the #319 gap:**

- Codegen maps enum params to schema `"type": "object"` (`x-ms-csdl-type: mscrm.<Enum>` in the Schema.json, but only `"type": "object"` reaches `dataSourcesInfo.ts`). The runtime therefore falls through to `String(value)` and emits the value bare via an OData parameter alias.
- Passing a bare member name (`"Default"`) → inner **HTTP 404** `No HTTP resource was found that matches the request URI '.../RetrieveCurrentOrganization(AccessType=@p1)?@p1=Default'` — Dataverse cannot bind an untyped literal to the enum parameter.
- Passing the **fully-qualified OData enum literal** (`"Microsoft.Dynamics.CRM.EndpointAccessType'Default'"`, `"Microsoft.Dynamics.CRM.EntityFilters'Attributes'"`) → the runtime emits it verbatim as the alias value and Dataverse binds it correctly. Both test functions return real data.

So until codegen emits enum-aware schemas, the pattern for any single `mscrm.*` enum parameter is:

```ts
await SomeService.SomeOp(
  "Microsoft.Dynamics.CRM.<EnumType>'<MemberName>'" as unknown as Record<string, unknown>,
)
```

Both tests are wired into `src/pages/home.tsx` ("mscrm.* single-enum serialization test" card).

## Summary

`add-dataverse-api` generates a schema in `.power/schemas/appschemas/dataSourcesInfo.ts` and the runtime serializes function parameters via `toODataLiteral` in `node_modules/@microsoft/power-apps/dist/internal/data/core/data/executors/dataverseDataOperationExecutor.js`.

The runtime special-cases `type === 'string'` (it single-quotes the value) and a few other primitive types (`guid`, `datetimeoffset`/`datetime`, `binary`). Everything else falls through to `String(value)`. When codegen incorrectly maps a non-string CSDL type to schema type `"string"`, the value gets quoted and Dataverse rejects it with `0x80060888`.

## Confirmed affected cases

### 1. `Edm.Guid` (original issue #395) — FIXED in 1.2.7

**API:** `RetrieveAadUserPrivileges`
**Old generated schema:** `DirectoryObjectId` typed as `"string"`
**New generated schema (after `add-dataverse-api` in 1.2.7):** `DirectoryObjectId` has `"type": "string", "format": "guid"`
**Old runtime behavior:** GUID was single-quoted.
**Old error:** `Expression of type 'Edm.String' cannot be converted to type 'Edm.Guid'.`

**New usage:** pass the plain GUID string; the runtime emits it bare and URL-encodes it via an OData parameter alias.

**Workaround (pre-1.2.7):** edit schema to `"type": "guid"`, pass plain GUID string.

### 2. `Collection(Edm.String)` (original issue #395) — FIXED in 1.2.7

**API:** `RetrieveAadUserSetOfPrivilegesByNames`
**Generated schema:** `PrivilegeNames` typed as `"array"`
**Old runtime behavior:** `String(["prvCreateAccount"])` produced bare token `prvCreateAccount`.
**Old error:** `The parameter 'PrivilegeNames=prvCreateAccount' is not in scope.`

**New usage:** pass the raw array `["prvCreateAccount"]`; the runtime emits `JSON.stringify(...)` and URL-encodes it via an OData parameter alias.

**Workaround (pre-1.2.7):** pass `encodeURIComponent(JSON.stringify(["prvCreateAccount"]))`.

### 3. `Edm.DateTimeOffset` (new finding) — FIXED in 1.2.7

**API:** `LocalTimeFromUtcTime`
**Old generated schema:** `UtcTime` typed as `"string"`
**New generated schema (after `add-dataverse-api` in 1.2.7):** `UtcTime` has `"type": "string", "format": "datetimeoffset"`
**Old runtime behavior:** ISO date was single-quoted.
**Old error:** `Expression of type 'Edm.String' cannot be converted to type 'Edm.DateTimeOffset'.`

**New usage:** pass an ISO 8601 string or `Date` object; the runtime emits the bare literal and URL-encodes it via an OData parameter alias.

**Workaround (pre-1.2.7):** edit schema to `"type": "datetimeoffset"`, pass ISO 8601 string (`new Date().toISOString()`).

**Verified result:**

```json
{
  "@odata.context": "https://example.crm.dynamics.com/api/data/v9.2/$metadata#Microsoft.Dynamics.CRM.LocalTimeFromUtcTimeResponse",
  "LocalTime": "2026-07-09T16:32:45Z"
}
```

### 4. `Collection(Edm.Guid)` (new finding) — FIXED in 1.2.7

**API:** `RetrieveAadUserSetOfPrivilegesByIds`
**Old generated schema:**
- `DirectoryObjectId` typed as `"string"` (should be `"guid"`)
- `PrivilegeIds` typed as `"array"`

**New generated schema (after `add-dataverse-api` in 1.2.7):**
- `DirectoryObjectId` has `"type": "string", "format": "guid"`
- `PrivilegeIds` typed as `"array"`

**Old runtime behavior:** `String(["guid"])` produced a single bare GUID, not a collection.
**Old error:** `Expression of type 'Edm.Guid' cannot be converted to type 'Collection(Edm.Guid)'.`

**New usage:** pass the raw GUID array; the runtime emits `JSON.stringify(...)` and URL-encodes it via an OData parameter alias.

```ts
await RetrieveAadUserSetOfPrivilegesByIdsService.RetrieveAadUserSetOfPrivilegesByIds(
  user.objectId,
  ["d26fe964-230b-42dd-ad93-5cc879de411e"],
);
```

**Workaround (pre-1.2.7):** edit schema: `DirectoryObjectId` → `"type": "guid"`, and pass the collection as a URL-encoded JSON array.

**Verified result:**

```json
{
  "@odata.context": "https://example.crm.dynamics.com/api/data/v9.2/$metadata#Microsoft.Dynamics.CRM.RetrieveAadUserSetOfPrivilegesByIdsResponse",
  "RolePrivileges": [
    {
      "Depth": "Global",
      "PrivilegeId": "d26fe964-230b-42dd-ad93-5cc879de411e",
      "PrivilegeName": "prvCreateAccount"
    }
  ]
}
```

### 5. `Edm.Binary` (new finding) — FIXED in 1.2.7

**API:** `RetrieveMissingComponents`
**Old generated schema:** `CustomizationFile` typed as `"string"`
**New generated schema (after `add-dataverse-api` in 1.2.7):** `CustomizationFile` has `"type": "string", "format": "binary"`
**Old runtime behavior:** base64 content was single-quoted as a plain string.
**Old error:** `Expression of type 'Edm.String' cannot be converted to type 'Edm.Binary'`.

Additional old blocker for real solution zips: the runtime built inline OData function parameters, and Dataverse limits each OData segment to 260 characters. Real solution zips produce base64 far longer than that, so the request failed with `Bad Request - Error in query syntax` even when the binary literal format was correct. **1.2.7 now uses OData parameter aliases, so this limit no longer applies.**

**Verified error:**

```json
{
  "error": {
    "code": "0x80060888",
    "message": "Expression of type 'Edm.String' cannot be converted to type 'Edm.Binary'."
  }
}
```

**New usage (1.2.7):** pass the raw base64 string; the runtime emits `binary'<base64>'` and URL-encodes it via an OData parameter alias.

```ts
const zipB64 = await fetchZipAsBase64();
await RetrieveMissingComponentsService.RetrieveMissingComponents(zipB64);
```

**Workaround (pre-1.2.7):** use schema type `"binary"` and pass `encodeURIComponent("binary'${base64}'")` as the value. URL-encoding was required because base64 output can contain `+`, `/`, and `=`, which otherwise corrupted the inline OData function URL.

### 6. `Collection(mscrm.*)` enum collection (new finding) — STILL BROKEN in 1.2.7 (re-verified 2026-08-21: serialization now accepted by Dataverse, remaining failure is environmental — see the 1.3.0 section above)

**API:** `QuerySchedule`
**Parameters:**
- `ResourceId`: `Edm.Guid` → fixed in 1.2.7 (schema now has `format: "guid"`)
- `Start`: `Edm.DateTimeOffset` → fixed in 1.2.7 (schema now has `format: "datetimeoffset"`)
- `End`: `Edm.DateTimeOffset` → fixed in 1.2.7 (schema now has `format: "datetimeoffset"`)
- `TimeCodes`: `Collection(mscrm.TimeCode)` → **still not serialized correctly**

**CLI behavior (1.2.7):** `npx power-apps add-dataverse-api --api-name QuerySchedule` now **succeeds**. It skips the non-entity `TimeCode` type (`[AddDataverseApi.SkipNonEntityType]`) instead of aborting with a 404. The schema and service files are generated, but `TimeCodes` is typed as a plain `"array"` with no enum-item metadata.

**Runtime behavior (1.2.7):** for `type: "array"` the runtime emits `JSON.stringify(items)`. Passing `["mscrm.TimeCode'Available'"]` produces `["mscrm.TimeCode'Available'"]`, but Dataverse expects the OData enum collection literal `[mscrm.TimeCode'Available']` (no quotes around the member). The call fails.

**Workaround:** none that works cleanly with the generated service in 1.2.7. The runtime has no enum-aware serialization path. You would need to call the Dataverse Web API directly, or wait for Microsoft to add `mscrm.*` enum handling to `toODataLiteral`.

**Status:** `ResourceId`, `Start`, and `End` are fixed after regenerating with 1.2.7; `TimeCodes` remains blocked.

## How the 1.2.7 fix works

The 1.2.7 runtime function signature is now `toODataLiteral(value, type, format)`:

```js
export function toODataLiteral(value, type, format) {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (type === 'guid' || format === 'guid' || format === 'uuid') {
    // validated against GUID grammar, then emitted bare
    return guid;
  }
  if (format === 'binary') {
    // validated as base64, then wrapped in binary'...'
    return `binary'${base64}'`;
  }
  if (format === 'duration') {
    return `duration'${duration}'`;
  }
  if (format === 'date') {
    return isoDate;
  }
  if (format === 'datetimeoffset') {
    return isoDateTime;
  }
  if (type === 'array' || Array.isArray(value)) {
    return JSON.stringify(items);
  }
  if (type === 'string') {
    return `'${String(value).replace(/'/g, "''")}'`;
  }
  return String(value);
}
```

All function parameters are assembled via OData parameter aliases:

```
FunctionName(Param1=@p1,Param2=@p2)?@p1=<encoded-literal>&@p2=<encoded-literal>
```

This means:

- `Edm.Guid`, `Edm.DateTimeOffset`, `Edm.Binary`, and `Edm.Duration` values are serialized correctly.
- Values are URL-encoded in one place, so special characters in strings/dates/GUIDs cannot corrupt the URL.
- Large binary payloads and long collections no longer hit Dataverse's 260-char OData segment limit.

### App-side usage after 1.2.7

Pass **native values**, not pre-formatted/URL-encoded strings:

- `Edm.Guid` → bare GUID string, e.g. `user.objectId`
- `Edm.DateTimeOffset` → ISO 8601 string or `Date`, e.g. `new Date().toISOString()`
- `Edm.Binary` → base64 string, e.g. `zipB64`
- `Collection(Edm.String)` / `Collection(Edm.Guid)` → raw array, e.g. `["prvCreateAccount"]`
- `Collection(mscrm.*)` enum collections → **still broken**; no clean generated-service pattern in 1.2.7

### Pre-1.2.7 workarounds (no longer needed)

- `encodeURIComponent(JSON.stringify([...]))` for collections
- `encodeURIComponent("binary'${base64}'")` for binary
- Manual `type` edits in `dataSourcesInfo.ts`

## Other types likely affected

Based on the environment's `$metadata` catalog, this CSDL type is also likely mis-mapped and broken for function calls:

- `Collection(mscrm.*)` enums — e.g. `QuerySchedule(TimeCodes: Collection(mscrm.TimeCode))`

`mscrm.*` single enum/complex params (e.g. `RetrieveCurrentOrganization(AccessType: mscrm.EndpointAccessType)`) are covered by upstream issue [microsoft/PowerAppsCodeApps#319](https://github.com/microsoft/PowerAppsCodeApps/issues/319) and are no longer tracked here.

## Files changed after regenerating with 1.2.7

- `.power/schemas/dataverse/*.Schema.json`
  - Regenerated by `npx power-apps add-dataverse-api --api-name <Name>`.
  - `DirectoryObjectId` now has `"format": "guid"`.
  - `UtcTime`, `Start`, `End` now have `"format": "datetimeoffset"`.
  - `CustomizationFile` now has `"format": "binary"`.
  - `PrivilegeIds`, `PrivilegeNames`, `TimeCodes` remain `"type": "array"`.
- `.power/schemas/appschemas/dataSourcesInfo.ts`
  - Regenerated by `add-dataverse-api`/`refresh-data-source`; now preserves `"format"` fields.
- `src/generated/services/*Service.ts`
  - Regenerated by `add-dataverse-api`.
- `src/pages/home.tsx`
  - Updated to pass native values for the fixed cases:
    - `RetrieveAadUserSetOfPrivilegesByNamesService.RetrieveAadUserSetOfPrivilegesByNames(user.objectId, [PRIVILEGE])`
    - `LocalTimeFromUtcTimeService.LocalTimeFromUtcTime(85, new Date().toISOString())`
    - `RetrieveMissingComponentsService.RetrieveMissingComponents(zipB64)`
    - `RetrieveAadUserSetOfPrivilegesByIdsService.RetrieveAadUserSetOfPrivilegesByIds(user.objectId, ["d26fe964-230b-42dd-ad93-5cc879de411e"])`
    - `QueryScheduleService.QuerySchedule(resourceId, start, end, ["mscrm.TimeCode'Available'"])` — still expected to fail (enum collection not handled)

## Regeneration warning

- `refresh-data-source` regenerates `.power/schemas/appschemas/dataSourcesInfo.ts` from the existing `.power/schemas/dataverse/*.Schema.json` files, but it **does not regenerate the schema.json files themselves**. If your schema.json files were created before 1.2.7, `refresh-data-source` will write the old buggy `type: "string"` entries back into `dataSourcesInfo.ts`.
- To get the 1.2.7 fix, re-run `npx power-apps add-dataverse-api --api-name <Name>` for each affected API. That command fetches fresh CSDL metadata and writes new schema.json files that include the `format` hints.
- `add-dataverse-api` still regenerates `dataSourcesInfo.ts`, but in 1.2.7 the generated entries are correct (they preserve `format`), so manual re-edits are no longer required.

## Fix status from Microsoft (as of 1.2.7)

✅ **Shipped in 1.2.7:**

1. **`toODataLiteral`** now consumes `format` hints and emits correct literals for `guid`, `datetimeoffset`, `date`, `binary`, and `duration`.
2. **`add-dataverse-api`** now writes `format` into `.power/schemas/dataverse/*.Schema.json` for the CSDL types above.
3. **`dataSourceInfoProcessor`** now preserves `format` into `.power/schemas/appschemas/dataSourcesInfo.ts`.
4. **URL encoding** is now applied centrally when building OData parameter aliases.
5. **Parameter aliases** are now used for all function parameters, removing the 260-char segment limit for binary/collections.

❌ **Still needed:**

1. **`Collection(mscrm.*)` enum collections** — `toODataLiteral` still emits a JSON array and has no enum-aware path. Need either:
   - per-item type metadata in the schema (so arrays of enum strings are emitted as `[Namespace'Member']`), or
   - a dedicated enum collection format hint.
2. **`mscrm.*` single enum/complex parameters** remain tracked in [microsoft/PowerAppsCodeApps#319](https://github.com/microsoft/PowerAppsCodeApps/issues/319) and are outside the scope of the original serialization bug.

## Remaining tests / known gaps

- ✅ **Long `Edm.Binary` function parameters** — verified fixed in 1.2.7 by OData parameter aliases. The `RetrieveMissingComponents` test with a real solution zip no longer hits the 260-char segment limit.
- ❌ **`Collection(mscrm.*)` enum collections** — e.g. `QuerySchedule(TimeCodes: Collection(mscrm.TimeCode))`. Still expected to fail because the runtime emits a JSON array instead of an OData enum collection literal.
- ❓ **`mscrm.*` complex type parameters** — e.g. functions that accept a single complex type (not yet identified in this app). Would likely need the same treatment as enum params.

## Notes

- Manual edits to `.power/schemas/appschemas/dataSourcesInfo.ts` are overwritten whenever `add-dataverse-api` or `refresh-data-source` regenerates the file.
- In 1.2.7, `add-dataverse-api` generates correct `format` hints, so manual edits to `dataSourcesInfo.ts` are no longer required **if** you regenerate the underlying `.power/schemas/dataverse/*.Schema.json` files.
- `refresh-data-source` alone is **not sufficient** to apply the 1.2.7 fix; it only rebuilds `dataSourcesInfo.ts` from the existing schema files.
- Patching `node_modules/@microsoft/power-apps/...` does **not** help in the Power Apps player because the active runtime is provided by the host (`apps.powerapps.com`), not by the app's local bundle. With 1.2.7, the app-side schema and generated values are the only things that need to be correct; the host runtime does the right serialization when given a `format` hint.
