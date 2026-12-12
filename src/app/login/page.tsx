"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import GoogleSignIn from "@/components/GoogleSignIn";
import Link from "next/link";
import { FileBadge } from "lucide-react";

export default function Login() {
  const params = useSearchParams();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const providerError = params.get("error");
  const message = error || (providerError === "OAuthAccountNotLinked"
    ? "Sign in with the method you originally used for this email."
    : providerError ? "Sign-in could not be completed. Please try again." : "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        redirectTo: "/dashboard",
      });
      if (result?.ok && result.url && !result.error) {
        window.location.assign("/dashboard");
        return;
      }
      setError(result?.error === "CredentialsSignin"
        ? "Invalid email or password."
        : "Sign-in is temporarily unavailable. Please try again later.");
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f0] flex items-center justify-center p-4">
      <div className="brut-card max-w-md w-full p-8 border-4">
        <div className="flex justify-center mb-8">
          <div className="bg-[#FFD60A] border-4 border-black p-2">
            <FileBadge className="w-8 h-8" />
          </div>
        </div>
        <h2 className="text-3xl font-black uppercase text-center mb-6">Sign In</h2>
        {message && (
          <div className="bg-[#FF4D6D] text-white p-3 font-bold border-2 border-black mb-4 uppercase text-sm">
            {message}
          </div>
        )}
        <GoogleSignIn>Continue with Google</GoogleSignIn>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-bold mb-2 uppercase text-sm">Email</label>
            <input
              type="email"
              className="brut-input border-2 border-black"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block font-bold mb-2 uppercase text-sm">Password</label>
            <input
              type="password"
              className="brut-input border-2 border-black"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button disabled={!ready || pending} type="submit" className="brut-btn brut-btn-yellow w-full mt-6 py-3 text-lg border-2 border-black">
            {pending ? "Signing in..." : "Login"}
          </button>
        </form>
        <p className="text-center mt-6 font-medium">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="font-bold underline decoration-2 decoration-cyan-400 underline-offset-4">
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
