import { createContext, useContext } from "react";

export const FeedbackContext = createContext(null);

export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error('Feedback components must be inside FeedbackProvider');
  return context;
}
