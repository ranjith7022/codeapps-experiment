/*!
 * Copyright (C) Microsoft Corporation. All rights reserved.
 * This file is auto-generated. Do not modify it manually.
 * Changes to this file may be overwritten.
 */

export const dataSourcesInfo = {
  "accounts": {
    "tableId": "",
    "version": "",
    "primaryKey": "accountid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "retrieveaaduserprivileges": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveAadUserPrivileges": {
        "path": "/api/data/v9.2/RetrieveAadUserPrivileges",
        "method": "GET",
        "parameters": [
          {
            "name": "DirectoryObjectId",
            "in": "query",
            "required": true,
            "type": "guid"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          }
        }
      }
    }
  },
  "retrieveaadusersetofprivilegesbynames": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveAadUserSetOfPrivilegesByNames": {
        "path": "/api/data/v9.2/RetrieveAadUserSetOfPrivilegesByNames",
        "method": "GET",
        "parameters": [
          {
            "name": "DirectoryObjectId",
            "in": "query",
            "required": true,
            "type": "guid"
          },
          {
            "name": "PrivilegeNames",
            "in": "query",
            "required": true,
            "type": "array"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          }
        }
      }
    }
  }
};
