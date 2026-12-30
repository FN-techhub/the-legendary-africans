"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkTlaAdmin } from "../../lib/adminAccess";
import { supabase } from "../../lib/supabaseClient";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError("Invalid email or password.");
      setLoading(false);
    } else {
      if (!(await checkTlaAdmin())) {
        await supabase.auth.signOut();
        setError("This account is not authorised for TLA administration.");
        setLoading(false);
        return;
      }
      router.push("/admin");
    }
  }

  return (
    <main className="admin-login-page">
      <form className="admin-login-form" onSubmit={handleLogin}>
        <h1>Admin Login</h1>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p className="admin-login-error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? "Logging in..." : "Log In"}
        </button>
      </form>
    </main>
  );
}
