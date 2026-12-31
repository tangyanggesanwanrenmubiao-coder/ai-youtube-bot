const appId = process.env.DISCORD_CLIENT_ID;
const token = process.env.DISCORD_TOKEN;
if (!appId || !token) throw new Error("DISCORD_CLIENT_ID and DISCORD_TOKEN are required");

const commands = [
  { name: "idea", description: "動画のアイデアを3つ作る" },
  { name: "script", description: "動画の台本を作る", options: [{ type: 3, name: "theme", description: "動画のテーマ", required: true, max_length: 100 }] },
  { name: "shorts", description: "YouTube Shorts用の台本案を作る", options: [{ type: 3, name: "theme", description: "動画のテーマ", required: true, max_length: 100 }] },
  { name: "video", description: "通常YouTube動画用の台本案を作る", options: [{ type: 3, name: "theme", description: "動画のテーマ", required: true, max_length: 100 }] },
  { name: "upload", description: "YouTube投稿機能の設定状況を確認する" },
  { name: "status", description: "Botの稼働状況を確認する" }
];

const response = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands)
});
if (!response.ok) throw new Error(`Discord API ${response.status}: ${await response.text()}`);
console.log("Slash commands registered.");
