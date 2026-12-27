"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { Check, MapPin } from "lucide-react";
import {
  cities,
  diets,
  allergens,
  profileInput,
  type Profile,
} from "../lib/domain/inputs";
import { Button } from "./ui";
import { message, post } from "./request";

const dietLabels = {
  veg: "Vegetarian",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
};
const titles = ["Delivery address", "Diet", "Allergens", "Default budget"];
export function ProfileForm({
  initial,
  next,
}: {
  initial: Profile | null;
  next?: string;
}) {
  const [step, move] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [saved, save] = useState(false);
  const [city, setCity] = useState<Profile["city"]>(
    initial?.city ?? "Bengaluru",
  );
  const [coords, locate] = useState([
    String(initial?.lat ?? cities[city][0]),
    String(initial?.lng ?? cities[city][1]),
  ]);
  const [diet, setDiet] = useState<Profile["diet"] | undefined>(initial?.diet);
  const [selected, choose] = useState(initial?.allergens ?? []);
  const router = useRouter();
  const onboard = next !== undefined;
  function visible(i: number) {
    return !onboard || step === i;
  }
  function change() {
    save(false);
    fail("");
  }
  return (
    <form
      method="post"
      className="stack"
      onChange={change}
      onSubmit={async (e) => {
        e.preventDefault();
        change();
        const form = new FormData(e.currentTarget);
        if (visible(1) && !diet) {
          fail("Select a diet before continuing.");
          return;
        }
        if (onboard && step < 3) {
          move(step + 1);
          return;
        }
        const parsed = profileInput.safeParse({
          city,
          address: form.get("address"),
          lat: Number(coords[0]),
          lng: Number(coords[1]),
          diet,
          allergens: selected,
          budget: Number(form.get("budget")),
        });
        if (!parsed.success) {
          fail("Check the address, coordinates, diet and budget.");
          return;
        }
        wait(true);
        try {
          await post("profile", parsed.data);
          if (onboard)
            location.replace(next === "/onboarding" ? "/profile" : next!);
          else {
            save(true);
            router.refresh();
          }
        } catch (e) {
          fail(message(e));
        } finally {
          wait(false);
        }
      }}
    >
      {onboard && (
        <div aria-live="polite">
          <small>Step {step + 1} of 4</small>
          <div className="progress">
            <motion.div
              transition={{ duration: 0.2, ease: "easeOut" }}
              animate={{ scaleX: (step + 1) / 4 }}
            />
          </div>
          <h1>{titles[step]}</h1>
        </div>
      )}
      <fieldset hidden={!visible(0)}>
        <legend className={onboard ? "sr-only" : ""}>Delivery address</legend>
        <div className="stack">
          <label>
            City
            <select
              value={city}
              onChange={(e) => {
                const c = e.target.value as Profile["city"];
                setCity(c);
                locate(cities[c].map(String));
              }}
            >
              {Object.keys(cities).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Street address
            <input
              name="address"
              autoComplete="street-address"
              minLength={3}
              maxLength={250}
              pattern=".*\S.*\S.*\S.*"
              required={visible(0)}
              defaultValue={initial?.address}
            />
          </label>
          <div className="row">
            {["Latitude", "Longitude"].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  type="number"
                  step="any"
                  min={i ? -180 : -90}
                  max={i ? 180 : 90}
                  required={visible(0)}
                  value={coords[i]}
                  onChange={(e) =>
                    locate(coords.map((v, n) => (n === i ? e.target.value : v)))
                  }
                />
              </label>
            ))}
          </div>
          <small>
            New addresses start at the city centre. Adjust the coordinates for
            your delivery location.
          </small>
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              if (!navigator.geolocation) {
                fail("Location unavailable. Enter coordinates manually.");
                return;
              }
              navigator.geolocation.getCurrentPosition(
                ({ coords: c }) => {
                  change();
                  locate([String(c.latitude), String(c.longitude)]);
                },
                () => fail("Location unavailable. Enter coordinates manually."),
                { timeout: 8000 },
              );
            }}
          >
            <MapPin size={18} />
            Use my location
          </Button>
        </div>
      </fieldset>
      <fieldset hidden={!visible(1)}>
        <legend className={onboard ? "sr-only" : ""}>Diet</legend>
        <div className="choices">
          {diets.map((d) => (
            <button
              type="button"
              key={d}
              className="chip"
              aria-pressed={diet === d}
              onClick={() => {
                change();
                setDiet(d);
              }}
            >
              {diet === d && <Check size={16} />}
              {dietLabels[d]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset hidden={!visible(2)}>
        <legend className={onboard ? "sr-only" : ""}>Allergens</legend>
        <p className="small mb-4">
          Select all that apply. Leave empty if none apply. The menus only cover
          these seven allergens.
        </p>
        <div className="choices">
          {allergens.map((a) => (
            <button
              key={a}
              type="button"
              className="chip capitalize"
              aria-pressed={selected.includes(a)}
              onClick={() => {
                change();
                choose(
                  selected.includes(a)
                    ? selected.filter((x) => x !== a)
                    : [...selected, a],
                );
              }}
            >
              {selected.includes(a) && <Check size={16} />}
              {a.replace("_", " ")}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset hidden={!visible(3)}>
        <legend className={onboard ? "sr-only" : ""}>Default budget</legend>
        <label>
          Budget per order (₹)
          <input
            name="budget"
            type="number"
            min="1"
            max="1000000"
            required={visible(3)}
            defaultValue={initial?.budget}
          />
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Profile saved.</p>}
      <div className="between">
        {onboard && step > 0 && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              change();
              move(step - 1);
            }}
          >
            Back
          </Button>
        )}
        <Button className="grow" disabled={busy}>
          {busy ? "Saving…" : onboard && step < 3 ? "Continue" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
