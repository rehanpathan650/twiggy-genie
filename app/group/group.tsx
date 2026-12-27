"use client";
import { useState } from "react";
import { post, message } from "../request";
import { Button } from "../ui";
import { allergens, diets } from "../../lib/domain/inputs";
type Data = {
  name: string;
  dishes: { name: string; id: string; price: number; allergens: string[] }[];
};
export default function Group() {
  const [menu, set] = useState<Data>(),
    [error, fail] = useState(""),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  async function submit(form: HTMLFormElement, dish_id?: string) {
    wait(true);
    fail("");
    say("");
    try {
      const f = new FormData(form);
      const person = {
        shared: f.has("shared"),
        name: f.get("name"),
        diet: f.get("diet"),
        allergens: f.getAll("allergen"),
      };
      const r = await post("commerce/join", {
        key: location.hash.slice(1),
        person,
        dish_id,
      });
      if (dish_id) say("One serving added. Only the host can check out.");
      else set(r);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="narrow stack"
      onChange={() => {
        set(undefined);
        say("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <h1>Join the group order</h1>
      <p>
        Items are checked against your preferences and the host’s. Your name and
        dietary restrictions may appear on the host’s receipt. Do not share
        dishes without checking everyone’s allergies.
      </p>
      <label>
        First name
        <input name="name" required maxLength={40} />
      </label>
      <label>
        Diet
        <select name="diet" required defaultValue="">
          <option value="" disabled>
            Select your diet
          </option>
          {diets.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Allergens</legend>
        <div className="choices">
          {allergens.map((a) => (
            <label className="row min-h-11" key={a}>
              <input type="checkbox" name="allergen" value={a} />
              {a.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="row">
        <input type="checkbox" name="shared" />
        Share my dish with everyone in the basket
      </label>
      {!menu && <Button disabled={busy}>Find matching dishes</Button>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{status}</p>
      {menu && <h2>{menu.name}</h2>}
      {menu && !menu.dishes.length && <p>No matching dishes.</p>}
      {menu?.dishes.map((d) => (
        <div className="card between" key={d.id}>
          <div>
            {d.name} · ₹{d.price}
            <p>{d.allergens.join(", ") || "No allergens listed"}</p>
          </div>
          <Button
            type="button"
            disabled={busy}
            variant="outline"
            onClick={(e) => submit(e.currentTarget.form!, d.id)}
          >
            Add
          </Button>
        </div>
      ))}
    </form>
  );
}
