"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, Radar } from "lucide-react";

type LoginScreenProps = {
  loginAction: (password: string) => Promise<{ ok: boolean; message: string }>;
  passwordConfigured: boolean;
};

export function LoginScreen({ loginAction, passwordConfigured }: LoginScreenProps) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function submit() {
    setMessage(null);
    startTransition(async () => {
      const result = await loginAction(password);
      setMessage(result.message);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-mark">
          <Radar size={24} />
        </div>
        <h1>需求雷达</h1>
        <p>{passwordConfigured ? "请输入固定访问密码。" : "尚未配置 APP_PASSWORD，请先在 .env.local 中设置固定访问密码。"}</p>

        {passwordConfigured ? (
          <div className="login-form">
            <label>
              <span>访问密码</span>
              <input
                autoComplete="current-password"
                autoFocus
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    submit();
                  }
                }}
                type="password"
                value={password}
              />
            </label>
            <button disabled={isPending || password.length === 0} onClick={submit} type="button">
              <LockKeyhole size={16} />
              进入系统
            </button>
          </div>
        ) : null}

        {message ? <div className="login-message">{message}</div> : null}
      </section>
    </main>
  );
}
