import {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder,
  AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  EmbedBuilder
} from "discord.js";
import { google } from "googleapis";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import express from "express";

const execFileAsync = promisify(execFile);
const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
if (!token || !clientId) {
  console.error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required.");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder().setName("idea").setDescription("動画のアイデアを3つ作る"),
  new SlashCommandBuilder().setName("script").setDescription("動画の台本を作る")
    .addStringOption(o => o.setName("theme").setDescription("動画のテーマ").setRequired(true).setMaxLength(100)),
  new SlashCommandBuilder().setName("shorts").setDescription("縦型YouTube Shorts動画を作る")
    .addStringOption(o => o.setName("theme").setDescription("動画のテーマ").setRequired(true).setMaxLength(100)),
  new SlashCommandBuilder().setName("video").setDescription("横型YouTube動画を作る")
    .addStringOption(o => o.setName("theme").setDescription("動画のテーマ").setRequired(true).setMaxLength(100)),
  new SlashCommandBuilder().setName("upload").setDescription("最後に作った動画をYouTubeへ投稿（確認あり）")
].map(c => c.toJSON());

const app = express();\napp.get("/healthz", (_req, res) => res.status(200).send("ok"));\napp.listen(process.env.PORT || 3000, "0.0.0.0", () => console.log("Health server ready"));\n\nconst client = new Client({ intents: [GatewayIntentBits.Guilds] });
const lastVideos = new Map();
const pendingUploads = new Map();

function makeScript(theme) {
  return [
    `テーマ：${theme}`,
    `まずは「${theme}」のポイントを見ていきましょう。`,
    "知っておくと役立つポイントを、わかりやすく紹介します。",
    "大切なのは、ひとつずつ試して理解することです。",
    "最後まで見てくれてありがとう！"
  ];
}

function escapeXml(s) {
  return s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
}

async function renderVideo(theme, vertical, userId) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ytbot-"));
  const width = vertical ? 1080 : 1920;
  const height = vertical ? 1920 : 1080;
  const lines = makeScript(theme);
  const slides = [theme, lines[1], lines[2], lines[3], lines[4]];
  const concat = [];
  for (let i = 0; i < slides.length; i++) {
    const label = escapeXml(slides[i]);
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#172554"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <text x="50%" y="42%" text-anchor="middle" fill="white" font-size="${vertical ? 66 : 72}" font-family="Noto Sans CJK JP, sans-serif" font-weight="bold">${label}</text>
      <text x="50%" y="90%" text-anchor="middle" fill="#ddd6fe" font-size="34" font-family="sans-serif">${i+1} / ${slides.length}</text>
    </svg>`;
    const png = path.join(dir, `slide${i}.png`);
    await sharp(Buffer.from(svg)).png().toFile(png);
    concat.push(png);
  }
  const list = path.join(dir, "list.txt");
  await fs.writeFile(list, concat.map(p => `file '${p}'\nduration 6`).join("\n") + `\nfile '${concat.at(-1)}'\n`);
  const output = path.join(dir, "video.mp4");
  await execFileAsync("ffmpeg", ["-y","-f","concat","-safe","0","-i",list,"-vf",`scale=${width}:${height},format=yuv420p,fps=24`,"-c:v","libx264","-preset","ultrafast","-movflags","+faststart","-pix_fmt","yuv420p",output], {timeout:120000});
  lastVideos.set(userId, { path: output, theme, vertical });
  return output;
}

function youtubeClient() {
  const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN } = process.env;
  if (!YOUTUBE_CLIENT_ID || !YOUTUBE_CLIENT_SECRET || !YOUTUBE_REFRESH_TOKEN) return null;
  const auth = new google.auth.OAuth2(YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN });
  return google.youtube({ version: "v3", auth });
}

client.once("ready", () => console.log(`Logged in as ${client.user.tag}`));

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isButton()) {
      const pending = pendingUploads.get(interaction.user.id);
      if (!pending || interaction.customId !== "yt_confirm_upload") return;
      pendingUploads.delete(interaction.user.id);
      await interaction.update({ content: "YouTubeへ投稿しています…", components: [] });
      const yt = youtubeClient();
      if (!yt) {
        await interaction.followUp({ content: "YouTube連携の設定がまだありません。Renderの環境変数にYouTube OAuth情報を設定してください。", ephemeral: true });
        return;
      }
      const video = lastVideos.get(interaction.user.id);
      if (!video) {
        await interaction.followUp({ content: "先に /shorts または /video で動画を作ってね。", ephemeral: true });
        return;
      }
      const title = video.theme.slice(0, 95);
      const response = await yt.videos.insert({
        part: ["snippet","status"],
        requestBody: {
          snippet: { title, description: "Discord AI YouTube Botで作成", categoryId: "22" },
          status: { privacyStatus: "private", selfDeclaredMadeForKids: false }
        },
        media: { body: (await import("node:fs")).createReadStream(video.path) }
      });
      await interaction.followUp({ content: `投稿しました（非公開）: https://www.youtube.com/watch?v=${response.data.id}` });
      return;
    }

    if (!interaction.isChatInputCommand()) return;
    const command = interaction.commandName;
    if (command === "idea") {
      await interaction.reply({ content: "動画アイデア案：\n1. 初心者が知っておきたい基本\n2. よくある疑問を3つ解説\n3. 1分でわかる便利な豆知識" });
    } else if (command === "script") {
      const theme = interaction.options.getString("theme", true);
      await interaction.reply({ content: makeScript(theme).join("\n\n").slice(0,1900) });
    } else if (command === "shorts" || command === "video") {
      await interaction.deferReply();
      const theme = interaction.options.getString("theme", true);
      const output = await renderVideo(theme, command === "shorts", interaction.user.id);
      await interaction.editReply({ content: `動画を作成したよ（${command === "shorts" ? "縦型 Shorts" : "横型"}）。今の試作版は文字スライド動画だよ。\nテーマ：${theme}`, files: [new AttachmentBuilder(output)] });
    } else if (command === "upload") {
      const video = lastVideos.get(interaction.user.id);
      if (!video) {
        await interaction.reply({ content: "先に /shorts または /video で動画を作ってね。", ephemeral: true });
      } else if (!youtubeClient()) {
        await interaction.reply({ content: "YouTube連携がまだ設定されていません。RenderにYouTube OAuth情報を設定する必要があります。", ephemeral: true });
      } else {
        pendingUploads.set(interaction.user.id, true);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("yt_confirm_upload").setLabel("非公開で投稿する").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("yt_cancel_upload").setLabel("キャンセル").setStyle(ButtonStyle.Secondary)
        );
        await interaction.reply({ content: `「${video.theme}」をYouTubeへ非公開で投稿しますか？`, components: [row], ephemeral: true });
      }
    }
  } catch (err) {
    console.error(err);
    const message = "エラーが発生しました。RenderのLogsを確認してください。";
    if (interaction.deferred || interaction.replied) await interaction.followUp({ content: message, ephemeral: true }).catch(()=>{});
    else await interaction.reply({ content: message, ephemeral: true }).catch(()=>{});
  }
});

client.on("interactionCreate", async interaction => {
  if (interaction.isButton() && interaction.customId === "yt_cancel_upload") {
    pendingUploads.delete(interaction.user.id);
    await interaction.update({ content: "投稿をキャンセルしました。", components: [] });
  }
});

const rest = new REST({ version: "10" }).setToken(token);
await rest.put(Routes.applicationCommands(clientId), { body: commands });
await client.login(token);
