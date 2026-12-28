import { useEffect, useState } from "react";

import api from "../api/client.js";
import { serverError } from "./ui/index.jsx";

// Loads one of the signed-in teacher's own lists. The API knows who is asking, so no teacher id is ever sent.
export default function useMine(path, failure) {
  const [state, setState] = useState({ data: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    api
      .get(path)
      .then(({ data }) => !cancelled && setState({ data, error: "" }))
      .catch((err) => !cancelled && setState({ data: null, error: serverError(err, failure) }));
    return () => {
      cancelled = true;
    };
  }, [path, failure]);

  return { ...state, loading: !state.data && !state.error };
}
