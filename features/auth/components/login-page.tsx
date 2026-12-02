"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";

import { ThemeToggle } from "@/components/shared/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/components/app/user-provider";
import { appToast } from "@/lib/app-toast";
import { fallbackBranding, getCachedBranding, loadAppBranding } from "@/lib/app-branding";

const highlights = [
  "Kanban triage board with drag and drop workflow",
  "Issue severity, ownership, and release visibility in one place",
  "Dark mode and consistent shadcn-based product UI",
];

export function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useCurrentUser();
  const [isPending, startTransition] = useTransition();
  const [branding, setBranding] = useState(getCachedBranding() ?? fallbackBranding);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    let active = true;
    loadAppBranding().then((result) => { if (active) setBranding(result); });
    return () => { active = false; };
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    startTransition(async () => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok) {
          appToast.error({
            title: "Login failed",
            description: data?.error ?? "Something went wrong, please try again.",
          });
          return;
        }

        await refreshUser();
        appToast.success({
          title: "Login successful",
          description: `Welcome back, ${data.user.name}. Redirecting to your workspace.`,
        });

        router.push("/");
        router.refresh();
      } catch {
        appToast.error({
          title: "Login failed",
          description: "Unable to reach the server, please try again.",
        });
      }
    });
  }

  return (
    <div className="relative min-h-svh overflow-x-hidden overflow-y-auto lg:h-svh lg:overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_32%),radial-gradient(circle_at_bottom_right,color-mix(in_oklab,var(--accent)_30%,transparent),transparent_28%)]" />

      <div className="relative mx-auto flex min-h-svh max-w-7xl flex-col px-4 py-4 sm:px-6 lg:h-full lg:min-h-0 lg:px-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex max-w-[calc(100%-4rem)] items-center gap-3 rounded-full border bg-card/80 px-3 py-2 backdrop-blur sm:px-4"
          >
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Bug className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{branding.name}</span>
            </span>
          </Link>

          <ThemeToggle />
        </div>

        <div className="grid flex-1 gap-6 py-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-8 lg:py-6">
          <section className="order-2 hidden space-y-4 self-center lg:order-1 lg:block lg:space-y-5">
            <Badge variant="secondary" className="gap-2 px-3 py-1">
              <ShieldCheck className="size-3.5" />
              Secure engineering access
            </Badge>

            <div className="max-w-xl space-y-3">
              <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Kelola bug tim Anda dengan lebih rapi.
              </h1>
              <p className="text-sm leading-6 text-muted-foreground sm:text-base">
                Masuk untuk melanjutkan triage dan memantau issue.
              </p>
            </div>

            <div className="hidden gap-4 md:grid md:grid-cols-3">
              <Card className="bg-card/85 backdrop-blur">
                <CardHeader>
                  <Bug className="size-5 text-primary" />
                  <CardTitle className="text-base">Track every bug</CardTitle>
                  <CardDescription>Catat dan pantau issue dari satu tempat.</CardDescription>
                </CardHeader>
              </Card>
              <Card className="bg-card/85 backdrop-blur">
                <CardHeader>
                  <LockKeyhole className="size-5 text-primary" />
                  <CardTitle className="text-base">SSO ready</CardTitle>
                  <CardDescription>Masuk aman untuk internal workspace.</CardDescription>
                </CardHeader>
              </Card>
              <Card className="bg-card/85 backdrop-blur">
                <CardHeader>
                  <CheckCircle2 className="size-5 text-primary" />
                  <CardTitle className="text-base">Fast triage</CardTitle>
                  <CardDescription>Board, issue list, dan notes tetap sinkron.</CardDescription>
                </CardHeader>
              </Card>
            </div>

            <Card className="max-w-2xl bg-card/80 backdrop-blur">
              <CardHeader>
                <CardTitle className="text-lg">What you get after login</CardTitle>
                <CardDescription>
                  Fondasi auth ini tetap satu desain dengan shell bug tracker yang sudah ada.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {highlights.map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <CheckCircle2 className="size-3.5" />
                    </span>
                    <p className="text-sm leading-6 text-muted-foreground">{item}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>

          <section className="order-1 flex justify-center lg:order-2 lg:self-center lg:justify-end">
            <Card className="w-full max-w-md border-border/70 bg-card/92 shadow-xl backdrop-blur">
              <CardHeader className="space-y-2 pb-4">
                <CardTitle className="text-xl sm:text-2xl">Welcome back</CardTitle>
                <CardDescription>
                  Sign in to continue to your workspace.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <form className="space-y-3" onSubmit={handleSubmit}>
                  <div className="grid gap-2">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                      id="email"
                      onChange={(event) => setEmail(event.target.value)}
                      value={email}
                      type="email"
                      placeholder="you@company.com"
                      disabled={isPending}
                      required
                    />
                  </div>

                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="password">Password</Label>
                      <Link
                        href="/login"
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <Input
                      id="password"
                      onChange={(event) => setPassword(event.target.value)}
                      value={password}
                      type="password"
                      placeholder="Enter your password"
                      disabled={isPending}
                      required
                    />
                  </div>

                 <Button className="w-full" disabled={isPending} size="lg" type="submit">
                  {isPending ? "Signing in..." : "Sign in to dashboard"}
                  <ArrowRight />
                </Button>
                </form>

                <p className="text-center text-sm text-muted-foreground">
                  Need access from another team?{" "}
                  <Link href="/login" className="font-medium text-primary hover:underline">
                    Request workspace invite
                  </Link>
                </p>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
