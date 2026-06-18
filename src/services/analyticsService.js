// Analytics tracking stub
export const logEvent = (eventName, eventData = {}) => {
  const logData = {
    event: eventName,
    timestamp: new Date().toISOString(),
    data: eventData
  };
  // In development, log to console. In production, this can send to an analytics endpoint.
  if (process.env.NODE_ENV !== "production") {
    console.log("[Analytics]", logData);
  }
};
