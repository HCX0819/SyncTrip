"use client";
import { LanguagePicker, useText } from "@/components/Language";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Compass, Heart, MapPin, Route, Bookmark, Users } from "lucide-react";
import "./welcome.css";

const stops = ["Fushimi Inari", "Pontocho Alley", "Nishiki Market"];
export default function Welcome() {
  const t = useText();
  const [likes, setLikes] = useState<number[]>([]);
  const [plan, setPlan] = useState(false);
  const votes = (i: number) => [3, 2, 3][i] + Number(likes.includes(i));
  return (
    <main className="welcome" lang={t("en", "ms", "zh")}>
      <header>
        <strong>
          <Compass size={30} /> SyncTrip
        </strong>
        <nav>
          <a href="#steps">{t("How it works", "Cara guna", "使用指南")}</a>
          <a href="#demo">{t("Demo trip", "Demo", "示例")}</a>
          <a href="#faq">FAQ</a>
        </nav>
        <LanguagePicker />
        <Link className="outline" href="/login">
          {t("Sign in", "Log masuk", "登录")} <ArrowRight size={16} />
        </Link>
      </header>
      <section className="hero">
        <div>
          <small>
            <span /> {t("GROUP TRAVEL PLANNER", "PERANCANG PERCUTIAN", "多人旅行计划")}
          </small>
          <h1>
            {t("From saved reels", "Dari video", "从收藏短片")}
            <br />
            {t("to ", "ke ", "到")}
            <em>{t("real trips.", "destinasi.", "一起出发。")}</em>
          </h1>
          <p>
            {t(
              "Collect places from TikTok and Instagram, vote with friends, and turn your favorites into a day-by-day plan.",
              "Simpan tempat daripada TikTok dan Instagram, undi bersama rakan dan rancang setiap hari perjalanan.",
              "从 TikTok 和 Instagram 收藏地点，与好友投票，一起规划每日行程。",
            )}
          </p>
          <div className="actions">
            <Link className="go" href="/login">
              {t("Start planning", "Mula merancang", "开始规划")} <ArrowRight size={18} />
            </Link>
            <a href="#demo">{t("Try a demo trip", "Cuba demo", "体验示例")} ↓</a>
          </div>
        </div>
        <div className="postcard">
          <div className="caption">
            <small>
              <MapPin size={15} /> {t("JAPAN", "JEPUN", "日本")}
            </small>
            <h2>{t("Kyoto in bloom", "Musim bunga di Kyoto", "京都花季")}</h2>
            {t("4 travelers · 3 days", "4 pengembara · 3 hari", "4人 · 3天")}
          </div>
          <div className="pick">
            <div />
            <div>
              <small>{t("GROUP FAVORITE", "PILIHAN RAMAI", "小组最爱")}</small>
              <b>Fushimi Inari</b>
              <span>♥ {t("4 of 4 votes", "4 daripada 4 undi", "4票赞成")}</span>
            </div>
          </div>
        </div>
      </section>
      <section id="steps">
        {[Bookmark, Users, Route].map((Icon, i) => (
          <article key={i}>
            <Icon />
            <div>
              <b>
                {
                  [
                    t("Save your finds", "Simpan tempat", "收藏地点"),
                    t("Decide together", "Pilih bersama", "一起决定"),
                    t("Plan each day", "Rancang setiap hari", "安排每一天"),
                  ][i]
                }
              </b>
              <p>
                {
                  [
                    t(
                      "Keep links and notes in one place.",
                      "Simpan pautan dan nota bersama.",
                      "集中保存链接和笔记。",
                    ),
                    t("Vote on the places you love.", "Undi tempat kegemaran anda.", "为喜欢的地点投票。"),
                    t("Map your stops and share costs.", "Peta laluan dan kongsi kos.", "规划路线，分摊费用。"),
                  ][i]
                }
              </p>
            </div>
          </article>
        ))}
      </section>
      <section id="demo">
        <small>{t("INTERACTIVE DEMO · KYOTO", "DEMO INTERAKTIF · KYOTO", "互动示例 · 京都")}</small>
        <h2>
          {plan
            ? t("Your day in Kyoto", "Sehari di Kyoto", "京都一日游")
            : t("Pick your favorites", "Pilih kegemaran anda", "选出你的最爱")}
        </h2>
        <p>
          {plan
            ? t(
                "Stops sorted by group votes. Try changing your choices.",
                "Tempat disusun mengikut undi. Cuba ubah pilihan anda.",
                "按票数排序，试试更改选择。",
              )
            : t(
                "Tap a heart to vote, then see your group’s itinerary.",
                "Tekan hati untuk mengundi dan lihat jadual perjalanan.",
                "点击爱心投票，查看小组行程。",
              )}
        </p>
        <div className="sample">
          {(plan ? [0, 1, 2].sort((a, b) => votes(b) - votes(a)) : [0, 1, 2]).map((i, n) => (
            <button
              key={i}
              aria-pressed={likes.includes(i)}
              onClick={() => {
                setLikes(likes.includes(i) ? likes.filter((x) => x !== i) : [...likes, i]);
                setPlan(false);
              }}
            >
              <span style={{ backgroundImage: "url(/travel/" + (i + 1) + ".jpg)" }} />
              <b>
                {plan ? n + 1 + ". " : ""}
                {stops[i]}
              </b>
              <Heart size={18} fill={likes.includes(i) ? "currentColor" : "none"} /> {votes(i)}
            </button>
          ))}
        </div>
        <button className="go" onClick={() => setPlan(!plan)}>
          {plan
            ? t("Back to voting", "Kembali mengundi", "返回投票")
            : t("Build a sample day", "Cipta contoh jadual", "生成示例行程")}{" "}
          <ArrowRight size={18} />
        </button>
      </section>
      <section id="faq">
        <h2>{t("Before you go", "Sebelum bertolak", "出发前")}</h2>
        <details>
          <summary>{t("How do friends join?", "Bagaimana cara rakan menyertai?", "朋友如何加入？")}</summary>
          {t(
            "Share your trip invite link. Friends sign in to join and vote.",
            "Kongsi pautan jemputan. Rakan log masuk untuk menyertai dan mengundi.",
            "分享邀请链接，朋友登录后即可加入并投票。",
          )}
        </details>
        <details>
          <summary>{t("Can I plan without dates?", "Boleh rancang tanpa tarikh?", "可以先不选日期吗？")}</summary>
          {t(
            "Yes. Save places first and add your travel dates later.",
            "Ya. Simpan tempat dahulu, pilih tarikh kemudian.",
            "可以，先收藏地点，再决定日期。",
          )}
        </details>
        <details>
          <summary>
            {t("Will my demo votes be saved?", "Adakah undian demo disimpan?", "示例投票会保存吗？")}
          </summary>
          {t(
            "Demo votes reset on reload. Sign in to create a shared trip.",
            "Undian demo ditetapkan semula selepas muat semula. Log masuk untuk mula.",
            "刷新会重置示例投票。登录后即可创建共享旅程。",
          )}
        </details>
      </section>
      <footer>
        <Link href="/privacy">{t("Privacy", "Privasi", "隐私")}</Link> ·{" "}
        <Link href="/terms">{t("Terms", "Terma", "条款")}</Link>
      </footer>
    </main>
  );
}
