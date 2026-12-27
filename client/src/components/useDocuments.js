import { useCallback, useEffect, useState } from "react";

import api from "../api/client.js";
import { serverError } from "./chairman/ui.jsx";

// The কার্যবিবরণী documents sent to the signed-in teacher, each with its own bill, if any.
export default function useDocuments() {
  const [documents, setDocuments] = useState(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [docs, bills] = await Promise.all([api.get("/api/proceedings"), api.get("/api/remunerations")]);
      const billOf = new Map(bills.data.data.map((bill) => [bill.proceedings, bill]));
      setDocuments(docs.data.data.map((doc) => ({ ...doc, bill: billOf.get(doc._id) || null })));
      setError("");
    } catch (err) {
      setError(serverError(err, "Could not load your documents"));
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { documents, error, reload };
}
