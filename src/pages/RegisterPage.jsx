import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { getPasswordStrength } from "../utils/validators";
import { 
  LoginRipple, 
  DispatchOrbitDisplay, 
  BoxReveal, 
  AnimatedInput, 
  BottomGradient 
} from "../components/AnimatedLogin";

export const RegisterPage = () => {
  const navigate = useNavigate();
  const {
    loginData,
    setLoginData,
    showPassword,
    setShowPassword,
    registrationPending,
    setRegistrationPending,
    registrationUsername,
    handleLocalSubmit,
    setIsRegistering
  } = useAuth();

  useEffect(() => {
    setIsRegistering(true);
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

        {/* Right Side – Registration Form */}
        <span className="w-1/2 min-h-screen flex flex-col justify-center items-center max-lg:w-full max-lg:px-[8%] pt-24 pb-12 px-8">
          <div className="flex flex-col gap-3 w-full max-w-sm mx-auto">
            {/* Header */}
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <p className="text-xs uppercase tracking-[0.25em] text-cyan-400/80 font-semibold">Dispatch Register</p>
            </BoxReveal>
            <BoxReveal boxColor="#1e293b" duration={0.3}>
              <h2 className="font-bold text-3xl text-white">
                {registrationPending ? "Check Your Email" : "Create account"}
              </h2>
            </BoxReveal>
            <BoxReveal boxColor="#1e293b" duration={0.3} className="pb-2">
              <p className="text-slate-400 text-sm max-w-sm">
                {registrationPending ? "Verify registration" : "Finish signup and join Dispatch"}
              </p>
            </BoxReveal>

            {registrationPending ? (
              <BoxReveal boxColor="#1e293b" duration={0.3} overflow="visible" width="100%">
                <div className="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8 text-center shadow-xl backdrop-blur-md">
                  <p className="text-sm uppercase tracking-[0.3em] text-cyan-300">Verification Link Sent</p>
                  <p className="text-slate-300">Registration succeeded for <span className="font-semibold text-white">{registrationUsername}</span>.</p>
                  <p className="text-sm text-slate-400 mt-2 font-medium">A verification link has been sent to your email address.</p>
                  <p className="text-xs text-slate-500 mt-1">Please click the link to activate your account before logging in.</p>
                  <button
                    onClick={() => {
                      setRegistrationPending(false);
                      setIsRegistering(false);
                      navigate("/login");
                    }}
                    className="relative group/btn mt-5 inline-flex w-full items-center justify-center rounded-md bg-gradient-to-br from-zinc-900 to-zinc-900 px-5 py-3 text-sm font-semibold text-white shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none hover:cursor-pointer"
                  >
                    {"Return to Login \u2192"}
                    <BottomGradient />
                  </button>
                </div>
              </BoxReveal>
            ) : (
              <>
                {/* Registration Form */}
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

                  {/* Email */}
                  <BoxReveal boxColor="#1e293b" duration={0.3}>
                    <label className="text-sm font-medium text-slate-200 leading-none">
                      Email <span className="text-red-500">*</span>
                    </label>
                  </BoxReveal>
                  <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                    <AnimatedInput
                      type="email"
                      placeholder="you@company.com"
                      value={loginData.email || ""}
                      onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    />
                  </BoxReveal>

                  {/* Operational Role */}
                  <BoxReveal boxColor="#1e293b" duration={0.3}>
                    <label className="text-sm font-medium text-slate-200 leading-none">
                      Operational Role <span className="text-red-500">*</span>
                    </label>
                  </BoxReveal>
                  <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                    <select
                      value={loginData.role || "Field Responder"}
                      onChange={(e) => setLoginData({ ...loginData, role: e.target.value })}
                      className="flex h-10 w-full rounded-md border-none bg-zinc-800 px-3 py-2 text-sm text-white shadow-[0px_0px_1px_1px_#404040] focus-visible:ring-[2px] focus-visible:ring-neutral-600 focus-visible:outline-none"
                    >
                      <option value="Supervisor">Supervisor (Admin)</option>
                      <option value="Radio Operator">Radio Operator (Admin)</option>
                      <option value="Field Responder">Field Responder</option>
                      <option value="Command Staff">Command Staff (Admin)</option>
                    </select>
                  </BoxReveal>

                  {/* Admin Passcode */}
                  {loginData.role !== "Field Responder" && (
                    <>
                      <BoxReveal boxColor="#1e293b" duration={0.3}>
                        <label className="text-sm font-medium text-slate-200 leading-none">
                          Admin Passcode <span className="text-red-500">*</span>
                        </label>
                      </BoxReveal>
                      <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                        <AnimatedInput
                          type="password"
                          placeholder="Enter secret passcode"
                          value={loginData.admin_code || ""}
                          onChange={(e) => setLoginData({ ...loginData, admin_code: e.target.value })}
                        />
                      </BoxReveal>
                    </>
                  )}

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
                    {(() => {
                      const strength = getPasswordStrength(loginData.password || "");
                      return (
                        <div className="mt-2 w-full animate-in fade-in duration-300">
                          <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
                            <div 
                              className={`h-full transition-all duration-300 ease-out ${strength.color}`}
                              style={{ width: `${strength.percentage}%` }}
                            />
                          </div>
                          <p className="text-xs mt-1 text-slate-400 text-right">{strength.label}</p>
                        </div>
                      );
                    })()}
                  </BoxReveal>

                  {/* Confirm Password */}
                  <BoxReveal boxColor="#1e293b" duration={0.3}>
                    <label className="text-sm font-medium text-slate-200 leading-none">
                      Confirm Password <span className="text-red-500">*</span>
                    </label>
                  </BoxReveal>
                  <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                    <AnimatedInput
                      type={showPassword ? "text" : "password"}
                      placeholder="Confirm your password"
                      value={loginData.confirmPassword || ""}
                      onChange={(e) => setLoginData({ ...loginData, confirmPassword: e.target.value })}
                    />
                  </BoxReveal>

                  {/* Submit Button */}
                  <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} overflow="visible">
                    <button
                      className="relative group/btn bg-gradient-to-br from-zinc-900 to-zinc-900 block w-full text-white rounded-md h-10 font-medium shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none hover:cursor-pointer mt-1"
                      type="submit"
                    >
                      Create Account {"\u2192"}
                      <BottomGradient />
                    </button>
                  </BoxReveal>
                </form>

                {/* Toggle Login / Register */}
                <BoxReveal boxColor="#1e293b" duration={0.3}>
                  <div className="mt-2 flex flex-col gap-3 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      onClick={() => {
                        setIsRegistering(false);
                        setLoginData({ username: "", password: "", confirmPassword: "", email: "", role: "Field Responder", admin_code: "" });
                        navigate("/login");
                      }}
                      className="font-medium text-cyan-300 hover:text-cyan-200 outline-none text-left"
                    >
                      Already have an account? Login
                    </button>
                  </div>
                </BoxReveal>
              </>
            )}
          </div>
        </span>
      </section>
    </div>
  );
};
