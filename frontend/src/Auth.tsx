
import { useState, type FormEvent } from "react";
import { Activity, Eye, EyeOff, LockKeyhole, Mail, User } from "lucide-react";
import api from "./lib/api";

interface AuthProps {
    onLoginSuccess: () => void;
}

interface AuthResponse {
    success: boolean;
    message: string;
    data?: {
        token?: string;
        user?: {
            id: string;
            name: string;
            email: string;
        };
    };
}

function Auth({ onLoginSuccess }: AuthProps) {
    const [isLogin, setIsLogin] = useState(true);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        setError("");
        setMessage("");
        setLoading(true);

        try {
            if (isLogin) {
                const response = await api.post<AuthResponse>(
                    "/auth/login",
                    { email, password }
                );

                const token = response.data.data?.token;
                const user = response.data.data?.user;

                if (!token || !user) {
                    throw new Error("Invalid login response from server");
                }

                localStorage.setItem("pulseops_token", token);
                localStorage.setItem("pulseops_user", JSON.stringify(user));

                onLoginSuccess();
            } else {
                const response = await api.post<AuthResponse>(
                    "/auth/register",
                    { name, email, password }
                );

                setMessage(response.data.message || "Registration successful.");

                setIsLogin(true);
                setPassword("");
            }
        } catch (err: unknown) {
            if (
                typeof err === "object" &&
                err !== null &&
                "response" in err
            ) {
                const axiosError = err as {
                    response?: {
                        data?: {
                            message?: string;
                        };
                    };
                };

                setError(
                    axiosError.response?.data?.message ||
                    "Something went wrong. Please try again."
                );
            } else if (err instanceof Error) {
                setError(err.message);
            } else {
                setError("Unable to connect to the server.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-10 text-zinc-100">
            <div className="w-full max-w-md">

                <div className="mb-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500">
                        <Activity size={30} />
                    </div>

                    <h1 className="text-3xl font-bold tracking-tight">
                        PulseOps
                    </h1>

                    <p className="mt-2 text-sm text-zinc-500">
                        API Monitoring & Incident Management
                    </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#111115] p-7 shadow-2xl">

                    <h2 className="text-xl font-semibold">
                        {isLogin ? "Welcome back" : "Create your account"}
                    </h2>

                    <p className="mt-2 text-sm text-zinc-500">
                        {isLogin
                            ? "Sign in to access your monitoring workspace."
                            : "Get started with your API monitoring workspace."
                        }
                    </p>

                    {error && (
                        <div className="mt-5 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                            {error}
                        </div>
                    )}

                    {message && (
                        <div className="mt-5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">
                            {message}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="mt-6 space-y-5">

                        {!isLogin && (
                            <div>
                                <label className="mb-2 block text-sm text-zinc-300">
                                    Full name
                                </label>

                                <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#09090b] px-3">
                                    <User size={18} className="text-zinc-500" />
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Enter your name"
                                        required
                                        className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-zinc-600"
                                    />
                                </div>
                            </div>
                        )}

                        <div>
                            <label className="mb-2 block text-sm text-zinc-300">
                                Email address
                            </label>

                            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#09090b] px-3">
                                <Mail size={18} className="text-zinc-500" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    required
                                    className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-zinc-600"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="mb-2 block text-sm text-zinc-300">
                                Password
                            </label>

                            <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#09090b] px-3">
                                <LockKeyhole size={18} className="text-zinc-500" />

                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    required
                                    minLength={6}
                                    className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-zinc-600"
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="text-zinc-500 hover:text-white"
                                    aria-label="Toggle password visibility"
                                >
                                    {showPassword
                                        ? <EyeOff size={18} />
                                        : <Eye size={18} />
                                    }
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full rounded-lg bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading
                                ? "Please wait..."
                                : isLogin
                                    ? "Sign in"
                                    : "Create account"
                            }
                        </button>
                    </form>

                    <div className="mt-6 border-t border-white/10 pt-5 text-center text-sm text-zinc-500">
                        {isLogin
                            ? "Don't have an account?"
                            : "Already have an account?"
                        }

                        <button
                            type="button"
                            onClick={() => {
                                setIsLogin(!isLogin);
                                setError("");
                                setMessage("");
                                setPassword("");
                            }}
                            className="ml-2 font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                            {isLogin ? "Register" : "Sign in"}
                        </button>
                    </div>
                </div>

                <p className="mt-6 text-center text-xs text-zinc-600">
                    Secure authentication powered by PulseOps
                </p>
            </div>
        </div>
    );
}

export default Auth;
