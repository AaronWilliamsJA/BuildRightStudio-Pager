import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { 
  LoginRipple, 
  DispatchOrbitDisplay, 
  BoxReveal, 
  AnimatedInput, 
  BottomGradient 
} from "../components/AnimatedLogin";

export const LoginPage = () => {
  const navigate = useNavigate();
  const {
    loginData,
    setLoginData,
    showPassword,
    setShowPassword,
    loginWithGoogle,
    handleLocalSubmit,
    setIsRegistering
  } = useAuth();

  useEffect(() => {
    setIsRegistering(false);
  }, [setIsRegistering]);

  return (
    <div
      className="min-h-screen flex font-light relative w-full"
      style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
    >
      {/* Return to Home button */}
      <div className="absolute top-6 left-6 md:left-12 z-50">
        <button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 bg-slate-950/40 border border-white/10 hover:border-cyan-400/30 backdrop-blur-lg py-2 px-4 rounded-full shadow-lg text-xs sm:text-sm font-semibold text-slate-400 hover:text-cyan-300 transition-all cursor-pointer group select-none"
        >
          <ArrowLeft className="h-4 w-4 group-hover:-translate-x-1 transition-transform" />
          <span>Return to Home</span>
        </button>
      </div>
      <section className="flex w-full max-lg:justify-center min-h-screen">
        {/* Left Side – Orbit Animation */}
        <span className="flex flex-col justify-center w-1/2 max-lg:hidden relative overflow-hidden">
          <LoginRipple mainCircleSize={100} />
          <DispatchOrbitDisplay />
        </span>

        {/* Right Side – Login Form */}
        <span className="w-1/2 min-h-screen flex flex-col justify-center items-center max-lg:w-full max-lg:px-[8%] pt-24 pb-12 px-8">
          <div className="flex flex-col gap-3 w-full max-w-sm mx-auto">
            {/* Header */}
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <p className="text-xs uppercase tracking-[0.25em] text-cyan-400/80 font-semibold">Dispatch Login</p>
            </BoxReveal>
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <h2 className="font-bold text-3xl text-white">Welcome back</h2>
            </BoxReveal>
            <BoxReveal boxColor="#1e293b" duration={0.3} className="pb-2">
              <p className="text-slate-400 text-sm max-w-sm">Sign in to your account</p>
            </BoxReveal>

            {/* Google Login Button */}
            <BoxReveal boxColor="#1e293b" duration={0.3} overflow="visible" width="100%">
              <button
                className="relative group/btn bg-transparent w-full rounded-md border border-white/20 h-10 font-medium outline-none hover:cursor-pointer text-white text-sm"
                type="button"
                onClick={() => loginWithGoogle()}
              >
                <span className="flex items-center justify-center w-full h-full gap-3">
                  <img
                    src="https://cdn1.iconfinder.com/data/icons/google-s-logo/150/Google_Icons-09-512.png"
                    width={22}
                    height={22}
                    alt="Google"
                    style={{ objectFit: "contain" }}
                  />
                  Login with Google
                </span>
                <BottomGradient />
              </button>
            </BoxReveal>

            <BoxReveal boxColor="#1e293b" duration={0.3} width="100%">
              <div className="flex items-center gap-4 my-1">
                <div className="flex-1 border-t border-dashed border-slate-700" />
                <p className="text-slate-500 text-xs font-medium">or</p>
                <div className="flex-1 border-t border-dashed border-slate-700" />
              </div>
            </BoxReveal>

            {/* Login Form */}
            <form onSubmit={handleLocalSubmit} className="flex flex-col gap-1">
              {/* Username */}
              <BoxReveal boxColor="#1e293b" duration={0.3}>
                <label className="text-sm font-medium text-slate-200 leading-none">
                  Username <span className="text-red-500">*</span>
                </label>
              </BoxReveal>
              <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                <AnimatedInput
                  type="text"
                  placeholder="Enter your username"
                  value={loginData.username}
                  onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
                />
              </BoxReveal>

              {/* Password */}
              <BoxReveal boxColor="#1e293b" duration={0.3}>
                <label className="text-sm font-medium text-slate-200 leading-none">
                  Password <span className="text-red-500">*</span>
                </label>
              </BoxReveal>
              <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                <div className="relative">
                  <AnimatedInput
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition z-10"
                  >
                    {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                  </button>
                </div>
              </BoxReveal>

              {/* Submit Button */}
              <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} overflow="visible">
                <button
                  className="relative group/btn bg-gradient-to-br from-zinc-900 to-zinc-900 block w-full text-white rounded-md h-10 font-medium shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none hover:cursor-pointer mt-1"
                  type="submit"
                >
                  Sign in {"\u2192"}
                  <BottomGradient />
                </button>
              </BoxReveal>
            </form>

            {/* Toggle Login / Register & Forgot Password */}
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <div className="mt-2 flex flex-col gap-3 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                <button
                  onClick={() => {
                    setIsRegistering(true);
                    setLoginData({ username: "", password: "", confirmPassword: "", email: "", role: "Field Responder", admin_code: "" });
                    navigate("/register");
                  }}
                  className="font-medium text-cyan-300 hover:text-cyan-200 outline-none text-left"
                >
                  Don't have an account? Create one
                </button>
                <span className="text-slate-500 cursor-pointer hover:text-slate-300 transition">Forgot password?</span>
              </div>
            </BoxReveal>
          </div>
        </span>
      </section>
    </div>
  );
};
