export const getPasswordStrength = (password = "") => {
  const pwd = password || "";
  const score = 0 
    + (pwd.length >= 8 ? 1 : 0) 
    + (/[A-Z]/.test(pwd) ? 1 : 0) 
    + (/\d/.test(pwd) ? 1 : 0) 
    + (/[!@#$%^&*(),.?":{}|<>]/.test(pwd) ? 1 : 0);
    
  const labels = ["Very Weak", "Weak", "Fair", "Good", "Strong"];
  const colors = ["bg-red-500", "bg-red-400", "bg-orange-400", "bg-yellow-400", "bg-green-500"];
  
  return {
    score,
    label: labels[score],
    color: colors[score],
    percentage: Math.max(10, (score / 4) * 100)
  };
};

export const isValidEmail = (email = "") => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};
