import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { whatsappLink } from "../utils/contact";
import Card from "./ui/Card";

function LoginLinkCard({ info, onClose }) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  if (!info) return null;

  const url = `${window.location.origin}/activate/${info.token}`;
  const first = String(info.member_name || info.username).split(" ")[0];
  const message =
    `Hello ${first}, this is your login link for ${user?.cooperative_name || "your cooperative"}:\n${url}\n\n` +
    `Open it to choose your password. Your username is ${info.username}. The link works once and expires in 3 days.`;
  const wa =
    whatsappLink(info.phone, message) ||
    `https://wa.me/?text=${encodeURIComponent(message)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this message:", message);
    }
  };

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Login link for {info.member_name}</h3>
          <p className="text-sm text-gray-500">
            Username: <strong>{info.username}</strong>.{" "}
            {info.kind === "reset"
              ? "Their old password no longer works."
              : "They choose their own password."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Done
        </button>
      </div>

      <input
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mt-3 bg-gray-50"
      />

      <div className="flex flex-wrap gap-2 mt-3">
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-green-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-green-700"
        >
          Send on WhatsApp{info.phone ? "" : " (choose a contact)"}
        </a>
        <button
          type="button"
          onClick={copy}
          className="border border-gray-300 rounded-md px-4 py-2 text-sm font-medium hover:bg-gray-50"
        >
          {copied ? "Copied" : "Copy message"}
        </button>
      </div>

      <p className="text-xs text-gray-500 mt-3">
        Send this only to {info.member_name}. It works once and expires in 3
        days. It can't be shown again after you click Done, and sending a new
        link cancels this one.
      </p>
    </Card>
  );
}

export default LoginLinkCard;
