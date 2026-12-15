
import { McpServer, createMcpHandler} from "@modelcontextprotocol/server";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";

import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE
} from "@modelcontextprotocol/ext-apps/server";

import { readFile } from "node:fs/promises";
import { z } from "zod";
import cors from "cors";

// Temporary attendance data
const data = [
  { div: "A", percent: 82 },
  { div: "B", percent: 71 }
];

// UI resource address
const uri = "ui://attendance/dashboard";

function createServer() {
  const server = new McpServer({
    name: "attendance",
    version: "1.0.0"
  });

  registerAppTool(
    server,
    "get_attendance",
    {
      description: "Show attendance by division",

      inputSchema: z.object({
        division: z.string().optional()
      }),

      _meta: {
        ui: {
          resourceUri: uri
        }
      }
    },
    async ({ division }) => {
      const rows = data.filter(
        (r) => !division || r.div === division
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(rows)
          }
        ],

        structuredContent: {
          rows
        }
      };
    }
  );

  registerAppResource(
    server,
    "Dashboard",
    uri,
    {},
    async () => ({
      contents: [
        {
          uri,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readFile("dist/index.html", "utf-8")
        }
      ]
    })
  );

  return server;
}


const app = createMcpExpressApp();

app.use(
  cors({
    origin: "http://localhost:8080"
  })
);

const handler = toNodeHandler(
  createMcpHandler(createServer)
);

app.all("/mcp", (req, res) =>
  void handler(req, res, req.body)
);

app.listen(3001, () => {
  console.log("MCP Server running at http://localhost:3001/mcp");
});
