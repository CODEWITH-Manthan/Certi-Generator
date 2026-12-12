"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileBadge } from "lucide-react";
import GoogleSignIn from "@/components/GoogleSignIn";

export default function Register() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, email, password }),
      });

      if (res.ok) {
        router.push("/login");
      } else {
        const data = await res.json();
        setError(data.message || "Registration failed");
      }
    } catch {
      setError("An error occurred. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f0] flex items-center justify-center p-4">
      <div className="brut-card max-w-md w-full p-8 border-4">
        <div className="flex justify-center mb-8">
          <div className="bg-[#00E5FF] border-4 border-black p-2">
            <FileBadge className="w-8 h-8" />
          </div>
        </div>
        <h2 className="text-3xl font-black uppercase text-center mb-6">Register</h2>
        {error && (
          <div className="bg-[#FF4D6D] text-white p-3 font-bold border-2 border-black mb-4 uppercase text-sm">
            {error}
          </div>
        )}

        <GoogleSignIn>Sign up with Google</GoogleSignIn>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-bold mb-2 uppercase text-sm">Name</label>
            <input
              type="text"
              className="brut-input border-2 border-black"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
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
          <button disabled={!ready} type="submit" className="brut-btn brut-btn-cyan w-full mt-6 py-3 text-lg border-2 border-black">
            Create Account
          </button>
        </form>
        <p className="text-center mt-6 font-medium">
          Already have an account?{" "}
          <Link href="/login" className="font-bold underline decoration-2 decoration-yellow-400 underline-offset-4">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
