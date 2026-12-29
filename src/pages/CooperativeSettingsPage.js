import React, { useState, useEffect } from "react";
import {
  getMyCooperative,
  updateMyCooperative,
  uploadLogo,
  deleteLogo,
} from "../api/api";
import { useAuth } from "../context/AuthContext";
import { logoSrc } from "../utils/logo";
import { logoFromFile } from "../utils/imageResize";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";

const inputClass = "w-full border border-gray-300 rounded-md px-3 py-2";

function CooperativeSettingsPage() {
  const { user, login } = useAuth();
  const [form, setForm] = useState({
    name: "",
    logo_url: "",
    primary_color: "#2f7ed8",
    contact_phone: "",
    contact_whatsapp: "",
    payment_note: "",
    repayment_rounding: 1,
    default_view: "month",
    interest_due_day: 1,
    interest_cycle: "month",
    interest_first_period: "next",
  });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [logoMessage, setLogoMessage] = useState(null);
  const [logoBusy, setLogoBusy] = useState(false);

  useEffect(() => {
    getMyCooperative().then((res) =>
      setForm({
        name: res.data.name || "",
        logo_url: res.data.logo_url || "",
        primary_color: res.data.primary_color || "#2f7ed8",
        contact_phone: res.data.contact_phone || "",
        contact_whatsapp: res.data.contact_whatsapp || "",
        payment_note: res.data.payment_note || "",
        repayment_rounding: res.data.repayment_rounding || 1,
        default_view: res.data.default_view || "month",
        interest_due_day: res.data.interest_due_day || 1,
        interest_cycle: res.data.interest_cycle || "month",
        interest_first_period: res.data.interest_first_period || "next",
      }),
    );
  }, []);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const uploaded = form.logo_url.startsWith("/api/cooperative-logo/");

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again
    if (!file) return;

    setLogoBusy(true);
    setLogoMessage(null);
    try {
      const image = await logoFromFile(file);
      const res = await uploadLogo({ image });
      setForm((current) => ({ ...current, logo_url: res.data.logo_url }));
      login({ ...user, logo_url: res.data.logo_url });
      setLogoMessage({
        text: "Logo saved. It now shows in the menu.",
        ok: true,
      });
    } catch (err) {
      setLogoMessage({
        text:
          err.response?.data?.error || err.message || "Couldn't save the logo.",
        ok: false,
      });
    } finally {
      setLogoBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!window.confirm("Remove the logo?")) return;
    setLogoBusy(true);
    setLogoMessage(null);
    try {
      await deleteLogo();
      setForm((current) => ({ ...current, logo_url: "" }));
      login({ ...user, logo_url: null });
      setLogoMessage({ text: "Logo removed.", ok: true });
    } catch (err) {
      setLogoMessage({
        text: err.response?.data?.error || "Couldn't remove the logo.",
        ok: false,
      });
    } finally {
      setLogoBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const res = await updateMyCooperative(form);
      setMessage({ text: "Saved.", ok: true });
      // Refresh the in-session details so the sidebar and tab title update straight away
      login({
        ...user,
        cooperative_name: res.data.name,
        logo_url: res.data.logo_url,
        primary_color: res.data.primary_color,
      });
    } catch (err) {
      setMessage({
        text: err.response?.data?.error || "Failed to save",
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-bold mb-4">Cooperative Settings</h2>
      <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
        <div>
          <label className="text-xs text-gray-500">Cooperative name</label>
          <input
            value={form.name}
            onChange={set("name")}
            required
            className={inputClass}
          />
        </div>

        <div>
          <label className="text-xs text-gray-500 block mb-2">Logo</label>
          <div className="flex items-center gap-4">
            {form.logo_url ? (
              <img
                src={logoSrc(form.logo_url)}
                alt=""
                className="w-16 h-16 rounded-full object-cover border border-gray-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-xs text-gray-400">
                None
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap gap-2">
                <label
                  className={`inline-block text-sm font-medium border border-gray-300 rounded-md px-3 py-2 ${
                    logoBusy
                      ? "opacity-50 cursor-wait"
                      : "cursor-pointer hover:bg-gray-50"
                  }`}
                >
                  {logoBusy
                    ? "Working..."
                    : uploaded
                      ? "Change picture"
                      : "Choose file"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFile}
                    disabled={logoBusy}
                    className="hidden"
                  />
                </label>
                {form.logo_url && (
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={logoBusy}
                    className="text-sm text-red-600 border border-red-200 hover:bg-red-50 rounded-md px-3 py-2"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500">
                PNG or JPG. It's shrunk for you and shown in a circle.
              </p>
            </div>
          </div>
          {logoMessage && (
            <p
              className={`text-sm mt-2 ${logoMessage.ok ? "text-green-600" : "text-red-600"}`}
            >
              {logoMessage.text}
            </p>
          )}

          {!uploaded && (
            <details className="mt-3">
              <summary className="text-xs text-gray-500 cursor-pointer">
                Or use a web address instead
              </summary>
              <input
                value={form.logo_url}
                onChange={set("logo_url")}
                className={`${inputClass} mt-2`}
                placeholder="https://..."
              />
            </details>
          )}
        </div>

        <div>
          <label className="text-xs text-gray-500">Primary colour</label>
          <input
            type="color"
            value={form.primary_color}
            onChange={set("primary_color")}
            className="h-10 w-20 border border-gray-300 rounded-md"
          />
        </div>

        <div className="border-t border-gray-100 pt-4">
          <h3 className="font-semibold mb-1">Loan repayments</h3>
          <label className="text-xs text-gray-500">
            Round loan installments and interest due to the nearest
          </label>
          <select
            value={form.repayment_rounding}
            onChange={set("repayment_rounding")}
            className={inputClass}
          >
            <option value={1}>₦1 (whole naira)</option>
            <option value={10}>₦10</option>
            <option value={50}>₦50</option>
            <option value={100}>₦100</option>
            <option value={500}>₦500</option>
            <option value={1000}>₦1,000</option>
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Used on the Payment Schedule, Fill expected and members' "What I
            owe". The last installment collects the remainder.
          </p>
        </div>
        <div className="border-t border-gray-100 pt-4 space-y-3">
          <h3 className="font-semibold">How amounts due are shown</h3>
          <div>
            <label className="text-xs text-gray-500">
              Members' "What I owe" opens by
            </label>
            <select
              value={form.default_view}
              onChange={set("default_view")}
              className={inputClass}
            >
              <option value="month">Month (monthly cooperative)</option>
              <option value="week">Week (weekly cooperative)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">
              Interest on loans is charged
            </label>
            <select
              value={form.interest_cycle}
              onChange={set("interest_cycle")}
              className={inputClass}
            >
              <option value="month">Monthly</option>
              <option value="four_weeks">
                Every 4 weeks from each loan's start
              </option>
            </select>
          </div>
          {form.interest_cycle === "month" ? (
            <>
              <div>
                <label className="text-xs text-gray-500">
                  A new loan's first interest shows
                </label>
                <select
                  value={form.interest_first_period}
                  onChange={set("interest_first_period")}
                  className={inputClass}
                >
                  <option value="booking">
                    In the month the loan is booked
                  </option>
                  <option value="next">In the month after</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">
                  Monthly interest falls due on day
                </label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={form.interest_due_day}
                  onChange={set("interest_due_day")}
                  className={`${inputClass} w-28`}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Used in the weekly view: interest shows in the week that holds
                  this day. Enter 23 if members pay on the 23rd.
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs text-gray-500">
              The first interest falls due 4 weeks after the loan is booked, on
              the amount borrowed. After that it falls due every 4 weeks, on the
              balance still owed. This takes effect once Step 4 is installed.
            </p>
          )}
        </div>
        <div className="border-t border-gray-100 pt-4">
          <h3 className="font-semibold mb-1">What members see</h3>
          <p className="text-xs text-gray-500 mb-3">
            Shown on each member's profile page.
          </p>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-gray-500">
                Admin phone number
              </label>
              <input
                value={form.contact_phone}
                onChange={set("contact_phone")}
                className={inputClass}
                placeholder="0803 000 0000"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500">
                WhatsApp number (can be the same)
              </label>
              <input
                value={form.contact_whatsapp}
                onChange={set("contact_whatsapp")}
                className={inputClass}
                placeholder="0803 000 0000"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500">
                Note on "What I owe" (optional)
              </label>
              <input
                value={form.payment_note}
                onChange={set("payment_note")}
                maxLength={200}
                className={inputClass}
                placeholder="Deductions run from the 23rd to the end of the month"
              />
            </div>
          </div>
        </div>

        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </form>
      {message && (
        <p
          className={`text-sm mt-3 ${message.ok ? "text-green-600" : "text-red-600"}`}
        >
          {message.text}
        </p>
      )}
    </Card>
  );
}

export default CooperativeSettingsPage;
