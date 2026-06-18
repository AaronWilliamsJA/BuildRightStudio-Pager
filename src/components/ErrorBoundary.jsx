import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ErrorBoundary] Caught an uncaught frontend exception:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          color: "#ff4d4d",
          backgroundColor: "#020617",
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          fontFamily: "sans-serif",
          textAlign: "center",
          padding: "20px"
        }}>
          <h2 style={{ marginBottom: "10px", fontWeight: "bold", fontSize: "24px" }}>Something went wrong.</h2>
          <p style={{ color: "#a0a0a5", fontSize: "16px" }}>Please refresh the application.</p>
        </div>
      );
    }

    return this.props.children;
  }
}
export default ErrorBoundary;
