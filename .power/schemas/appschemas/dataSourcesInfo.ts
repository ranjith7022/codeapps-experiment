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
  "localtimefromutctime": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "LocalTimeFromUtcTime": {
        "path": "/api/data/v9.2/LocalTimeFromUtcTime",
        "method": "GET",
        "parameters": [
          {
            "name": "TimeZoneCode",
            "in": "query",
            "required": true,
            "type": "number"
          },
          {
            "name": "UtcTime",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "datetimeoffset"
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
  "queryschedule": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "QuerySchedule": {
        "path": "/api/data/v9.2/QuerySchedule",
        "method": "GET",
        "parameters": [
          {
            "name": "ResourceId",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "guid"
          },
          {
            "name": "Start",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "datetimeoffset"
          },
          {
            "name": "End",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "datetimeoffset"
          },
          {
            "name": "TimeCodes",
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
            "type": "string",
            "format": "guid"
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
  "retrieveaadusersetofprivilegesbyids": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveAadUserSetOfPrivilegesByIds": {
        "path": "/api/data/v9.2/RetrieveAadUserSetOfPrivilegesByIds",
        "method": "GET",
        "parameters": [
          {
            "name": "DirectoryObjectId",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "guid"
          },
          {
            "name": "PrivilegeIds",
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
            "type": "string",
            "format": "guid"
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
  },
  "retrieveallentities": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveAllEntities": {
        "path": "/api/data/v9.2/RetrieveAllEntities",
        "method": "GET",
        "parameters": [
          {
            "name": "EntityFilters",
            "in": "query",
            "required": true,
            "type": "object"
          },
          {
            "name": "RetrieveAsIfPublished",
            "in": "query",
            "required": true,
            "type": "boolean"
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
  "retrievecurrentorganization": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveCurrentOrganization": {
        "path": "/api/data/v9.2/RetrieveCurrentOrganization",
        "method": "GET",
        "parameters": [
          {
            "name": "AccessType",
            "in": "query",
            "required": true,
            "type": "object"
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
  "retrieveentity": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveEntity": {
        "path": "/api/data/v9.2/RetrieveEntity",
        "method": "GET",
        "parameters": [
          {
            "name": "EntityFilters",
            "in": "query",
            "required": true,
            "type": "object"
          },
          {
            "name": "LogicalName",
            "in": "query",
            "required": false,
            "type": "string"
          },
          {
            "name": "MetadataId",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "guid"
          },
          {
            "name": "RetrieveAsIfPublished",
            "in": "query",
            "required": true,
            "type": "boolean"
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
  "retrieveenvironmentvariablevalue": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveEnvironmentVariableValue": {
        "path": "/api/data/v9.2/RetrieveEnvironmentVariableValue",
        "method": "GET",
        "parameters": [
          {
            "name": "DefinitionSchemaName",
            "in": "query",
            "required": true,
            "type": "string"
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
  "retrievemissingcomponents": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "RetrieveMissingComponents": {
        "path": "/api/data/v9.2/RetrieveMissingComponents",
        "method": "GET",
        "parameters": [
          {
            "name": "CustomizationFile",
            "in": "query",
            "required": true,
            "type": "string",
            "format": "binary"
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
