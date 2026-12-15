
import "dotenv/config";

import { GoogleGenAI } from "@google/genai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from your .env file.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const transport = new StdioClientTransport({
    command: process.platform === "win32" ? "npx.cmd" : "npx",
    args: ["tsx", "index.ts"]
  });

  const client = new Client({
    name: "attendai-client",
    version: "1.0.0"
  });

  let connected = false;
  let rl: ReturnType<typeof createInterface> | undefined;

  try {
    await client.connect(transport);
    connected = true;

    console.log("\nConnected to AttendAI MCP Server!");

    const toolList = await client.listTools();

    console.log("\nDiscovered MCP Tools:");
    toolList.tools.forEach(tool => console.log("-", tool.name));

    const geminiTools = [{
      functionDeclarations: [
        {
          name: "get_attendance",
          description: "Retrieve a student's attendance record.",
          parametersJsonSchema: {
            type: "object",
            properties: {
              rollNumber: { type: "string" }
            },
            required: ["rollNumber"]
          }
        },
        {
          name: "calculate_attendance",
          description: "Calculate attendance percentage and eligibility.",
          parametersJsonSchema: {
            type: "object",
            properties: {
              rollNumber: { type: "string" }
            },
            required: ["rollNumber"]
          }
        },
        {
          name: "attendance_dashboard",
          description: "Retrieve attendance and display the AttendAI dashboard.",
          parametersJsonSchema: {
            type: "object",
            properties: {
              rollNumber: { type: "string" }
            },
            required: ["rollNumber"]
          }
        }
      ]
    }];

    rl = createInterface({ input: stdin, output: stdout });

    const question = await rl.question("\nAsk AttendAI: ");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: question,
      config: {
        systemInstruction:
          "You are AttendAI, a student attendance assistant. " +
          "Use the appropriate attendance function for attendance questions. " +
          "Use attendance_dashboard when a dashboard is requested. " +
          "Never invent attendance records. Ask for a roll number if missing.",
        tools: geminiTools
      }
    });

    const functionCalls = response.functionCalls;

    if (!functionCalls?.length) {
      console.log("\nAttendAI:", response.text);
      return;
    }

    const functionResponses = [];

    for (const call of functionCalls) {
      if (!call.name) {
        throw new Error("Gemini returned a function call without a name.");
      }

      const discoveredTool = toolList.tools.find(
        tool => tool.name === call.name
      );

      if (!discoveredTool) {
        throw new Error(`Unknown MCP tool requested: ${call.name}`);
      }

      console.log(`\nGemini selected tool: ${call.name}`);
      console.log("Arguments:", call.args);

      const result = await client.callTool({
        name: call.name,
        arguments: (call.args ?? {}) as Record<string, unknown>
      });

      console.log("\nMCP Tool Result:");
      console.log(JSON.stringify(result, null, 2));

      functionResponses.push({
        functionResponse: {
          name: call.name,
          response: { result }
        }
      });
    }

    const finalResponse = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [
        { role: "user", parts: [{ text: question }] },
        response.candidates![0].content!,
        { role: "user", parts: functionResponses }
      ],
      config: {
        systemInstruction:
          "Answer using the attendance tool results. " +
          "Never invent or alter attendance values. " +
          "Do not claim a dashboard was visually rendered unless the host displays it."
      }
    });

    console.log("\n========== ATTENDAI RESPONSE ==========");
    console.log(finalResponse.text);
    console.log("=======================================");

  } catch (error) {
    console.error("\nAttendAI Error:", error);

  } finally {
    rl?.close();

    if (connected) {
      await client.close();
    } else {
      await transport.close().catch(() => {});
    }

    console.log("\nAttendAI disconnected.");
  }
}

main().catch(error => {
  console.error("AttendAI startup failed:", error);
  process.exitCode = 1;
});
