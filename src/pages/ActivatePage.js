import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { checkActivation, completeActivation } from "../api/api";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";

const inputClass = "w-full border border-gray-300 rounded-md px-3 py-2";

const rules = (password) => [
  { ok: password.length >= 8, text: "At least 8 characters" },
  {
    ok: /[A-Za-z]/.test(password) && /\d/.test(password),
    text: "Letters and numbers",
  },
];

function ActivatePage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    checkActivation(token)
      .then((res) => setInfo(res.data))
      .catch((err) =>
        setProblem(
          err.response?.data?.error ||
            "This link couldn't be opened. Please try again.",
        ),
      );
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords don't match");
      return;
    }
    setSaving(true);
    try {
      await completeActivation(token, password);
      setDone(true);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Couldn't set your password. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const wrap = (children) => (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">{children}</Card>
    </div>
  );

  if (problem) {
    return wrap(
      <>
        <h2 className="text-xl font-bold mb-2">This link can't be used</h2>
        <p className="text-sm text-gray-600 mb-4">{problem}</p>
        <Link to="/login" className="text-sm text-primary-600 hover:underline">
          Go to login
        </Link>
      </>,
    );
  }
  if (!info)
    return wrap(<p className="text-gray-500">Checking your link...</p>);

  if (done) {
    return wrap(
      <>
        <h2 className="text-xl font-bold mb-2">Your password is set</h2>
        <p className="text-sm text-gray-600 mb-1">Your username is:</p>
        <p className="font-bold text-lg mb-4">{info.username}</p>
        <Link
          to="/login"
          className="inline-block bg-primary-500 text-white rounded-md px-4 py-2 text-sm font-medium"
        >
          Go to login
        </Link>
      </>,
    );
  }

  return wrap(
    <>
      <h2 className="text-xl font-bold mb-1">Welcome, {info.member_name}</h2>
      <p className="text-sm text-gray-600 mb-1">{info.cooperative_name}</p>
      <p className="text-sm text-gray-600 mb-4">
        Your username is <strong>{info.username}</strong>. Choose a password to
        finish.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="text-xs text-gray-500">New password</label>
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
            className={inputClass}
          />
          <ul className="mt-1 text-xs space-y-0.5">
            {rules(password).map((r) => (
              <li
                key={r.text}
                className={r.ok ? "text-green-600" : "text-gray-400"}
              >
                {r.ok ? "✓" : "○"} {r.text}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <label className="text-xs text-gray-500">Confirm password</label>
          <input
            type={show ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            autoComplete="new-password"
            className={inputClass}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          Show passwords
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Set my password"}
        </Button>
      </form>
    </>,
  );
}

export default ActivatePage;
