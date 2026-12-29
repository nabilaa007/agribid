"use strict";
const $ = (id) => document.getElementById(id);
const escapeHTML = (value) =>
  String(value ?? "—").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const money = (n) => (n == null ? "—" : Number(n).toFixed(2));
const yes = (n) => n === true || Number(n) === 1;
const norm = (value) => String(value).trim().toLowerCase();
let user,
  page,
  revision = 0,
  bidTab = "All bids",
  category = "All",
  selectedCrop = "";
const buyer = () => user.role === "Buyer";
const uno = () => user.role === "UNO";

// The menu controls visibility. FastAPI must still authorize each operation.
const menus = {
  Buyer: { crops: "Browse Crops", lots: "Crop Lots", bids: "Bids", prices: "Price History" },
  "Krishi Officer": {
    verify: "Crop Verification",
    lots: "Lot Management",
    crops: "Crop Listings",
    prices: "Price History",
  },
  UNO: {
    crops: "Bidding Rules",
    bids: "Bids",
    lots: "Lot Management",
    verify: "Verification Records",
    prices: "Price History",
    reports: "Reports",
  },
};

function message(id, text, kind = "error") {
  $(id).className = text ? kind : "";
  $(id).textContent = text;
}

async function api(path, method = "GET", payload) {
  const options = { method, cache: "no-store" };
  if (payload) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(payload);
  }
  let response;
  try {
    response = await fetch("/api/" + path, options);
  } catch {
    throw Error("Cannot reach /api/" + path + ". Check the FastAPI server.");
  }
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (response.status === 401 && path !== "login") {
    signOutView(path === "me" ? "" : "Session expired. Please sign in again.");
    throw Error("Please sign in.");
  }
  if (!response.ok || data === null) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((x) => x.msg).join(", ")
          : response.ok
            ? "Expected JSON. Open AgriBid through FastAPI."
            : "Check the FastAPI terminal.";
    throw Error(`/api/${path} (HTTP ${response.status}) — ${detail}`);
  }
  return data;
}
function signOutView(reason) {
  revision++;
  user = null;
  $("editor").close();
  $("dashboardBox").hidden = true;
  $("rolePanel").replaceChildren();
  $("loginBox").hidden = false;
  $("password").value = "";
  message("msg", reason);
}
function start(account) {
  if (!Object.hasOwn(menus, account.role)) return signOutView("No dashboard for this role.");
  user = account;
  category = "All";
  selectedCrop = "";
  bidTab = "All bids";
  $("loginBox").hidden = true;
  $("dashboardBox").hidden = false;
  $("userInfo").textContent = user.name + " · " + user.role;
  const menu = menus[user.role];
  $("menu").replaceChildren();
  for (const [key, label] of Object.entries(menu)) {
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.page = key;
    button.onclick = () => show(key);
    $("menu").append(button);
  }
  show(Object.keys(menu)[0]);
}
$("loginForm").onsubmit = async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const result = await api("login", "POST", {
      email: $("email").value.trim(),
      password: $("password").value,
    });
    $("password").value = "";
    start(result.user);
  } catch (e) {
    message("msg", e.message);
  } finally {
    button.disabled = false;
  }
};
$("logout").onclick = async () => {
  try {
    await api("logout", "POST");
    signOutView("");
  } catch (e) {
    if (user) message("notice", e.message);
  }
};
$("refresh").onclick = () => show(page);

// Each card loads independently. Ignore responses from previous pages.
function card(title, render) {
  const section = document.createElement("section");
  section.innerHTML = `<h2>${title}</h2><div><p>Loading…</p></div>`;
  $("rolePanel").append(section);
  const box = section.lastElementChild;
  const version = revision;
  async function load() {
    box.innerHTML = "<p>Loading…</p>";
    try {
      await render(box, () => version === revision);
    } catch (e) {
      if (version !== revision) return;
      box.innerHTML = `<p class="error">${escapeHTML(e.message)}</p><button>Retry</button>`;
      box.querySelector("button").onclick = load;
    }
  }
  load();
}
function show(key, note = "", kind = "success") {
  if (!user || !Object.hasOwn(menus[user.role], key)) return;
  revision++;
  page = key;
  $("title").textContent = menus[user.role][key];
  $("rolePanel").replaceChildren();
  message("notice", note, kind);
  for (const btn of $("menu").children) {
    if (btn.dataset.page === key) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  if (key === "crops") card("Crop Listings & Bidding Rules", crops);
  if (key === "lots") card("Crop Lots & Combined Bidding", lots);
  if (key === "verify" && !uno()) card("Verify Crop & Assign Lot", verification);
  if (key === "verify" || (key === "lots" && !buyer()))
    card("Product Verification Records", inspections);
  if (key === "bids") card("Bid History & Review", bids);
  if (key === "prices") card("Historical Price Comparison", prices);
  if (key === "reports") card("Market Reports", reports);
}
function table(headers, rows, empty = "No records yet.") {
  const head = headers.map((h) => `<th scope="col">${h}</th>`).join("");
  const body = rows
    .map((row) => "<tr>" + row.map((cell) => `<td>${cell}</td>`).join("") + "</tr>")
    .join("");
  return `<div class="scroll" tabindex="0"><table><thead><tr>${head}</tr></thead>
    <tbody>${body || `<tr><td class="empty" colspan="${headers.length}">${empty}</td></tr>`}</tbody></table></div>`;
}
const tag = (label, kind = "") => `<span class="tag ${kind}">${label}</span>`;
const action = (i, label) => `<button data-row="${i}">${label}</button>`;
function bindRows(box, rows, handler) {
  box
    .querySelectorAll("[data-row]")
    .forEach((btn) => (btn.onclick = () => handler(rows[btn.dataset.row])));
}
function numberField(name, label, min = 0.01, max = "", value = "", step = 0.01) {
  return `<label>${label}<input required type="number" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
}
function edit(title, fields, label, submit) {
  const form = $("editForm");
  form.oninput = null;
  $("editTitle").textContent = title;
  message("editMsg", "");
  form.innerHTML =
    fields +
    `<div class="bar"><button>${label}</button><button type="button" class="light">Cancel</button></div>`;
  const cancel = form.querySelector("[type=button]");
  cancel.onclick = () => $("editor").close();
  $("editor").oncancel = (e) => {
    if (cancel.disabled) e.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector("button");
    button.disabled = cancel.disabled = true;
    try {
      const result = await submit(Object.fromEntries(new FormData(form)));
      $("editor").close();
      show(page, result.message || "Saved.", result.is_flagged ? "warn" : "success");
    } catch (err) {
      message("editMsg", err.message);
    } finally {
      button.disabled = cancel.disabled = false;
    }
  };
  $("editor").showModal();
  return form;
}

// Crop rules and bidding. The server checks the final bid again.
function status(item, minimum, maximum) {
  if (yes(item.is_expired)) return tag("Closed");
  if (+minimum > +maximum) return tag("Bid limit reached", "warn");
  return tag("In progress", "good");
}
function nextBid(c) {
  return +c.highest_bid > 0
    ? Math.max(+c.min_allowed_price, +money(+c.highest_bid + +c.min_bid_increment))
    : +c.min_allowed_price;
}
async function crops(box, live) {
  let rows = await api("crops-with-rules");
  if (!live()) return;
  if (buyer()) rows = rows.filter((c) => +c.verified_quantity > 0);
  const headings = [
    "Crop",
    "Verified quantity",
    "Grade",
    "Reference",
    "Range",
    "Min. raise",
    "Highest",
    "Deadline & Countdown",
    "Status",
  ];
  if (buyer() || uno()) headings.push("Action");
  box.innerHTML =
    "<p>Prices in BDT per unit. Deadlines use server time.</p>" +
    table(
      headings,
      rows.map((c, i) => {
        const verified = +c.verified_quantity > 0;
        const row = [
          escapeHTML(c.crop_name),
          verified ? escapeHTML(c.verified_quantity + " " + c.unit) : "Unverified",
          escapeHTML(c.verified_grade),
          money(c.reference_price),
          money(c.min_allowed_price) + " – " + money(c.max_allowed_price),
          money(c.min_bid_increment),
          money(c.highest_bid),
          escapeHTML(c.deadline),
          verified ? status(c, nextBid(c), c.max_allowed_price) : tag("Locked", "warn"),
        ];
        if (uno()) row.push(action(i, "Edit rule"));
        if (buyer())
          row.push(!yes(c.is_expired) && nextBid(c) <= +c.max_allowed_price ? action(i, "Bid") : "—");
        return row;
      }),
      "No eligible crops with active rules.",
    );
  bindRows(box, rows, (c) => {
    if (buyer()) {
      edit(
        "Place a per-unit bid",
        `<p>${escapeHTML(c.crop_name)} · ${money(nextBid(c))} – ${money(c.max_allowed_price)} BDT per ${escapeHTML(c.unit)}</p>` +
          numberField("bid_amount", "Unit bid (BDT)", nextBid(c), c.max_allowed_price),
        "Submit bid",
        (f) => api("bids", "POST", { crop_id: c.crop_id, bid_amount: +f.bid_amount }),
      );
    } else if (uno()) {
      edit(
        "Manage bidding rules",
        `<p>${escapeHTML(c.crop_name)}</p>` +
          numberField("reference_price", "Reference price", 0.01, "", c.reference_price) +
          numberField("min_price_percent", "Minimum (%)", 0, 999.99, c.min_price_percent) +
          numberField("max_price_percent", "Maximum (%)", 0.01, 999.99, c.max_price_percent) +
          numberField("min_bid_increment", "Minimum increment", 0.01, "", c.min_bid_increment) +
          numberField("max_bidding_duration", "Duration (hours)", 1, "", c.max_bidding_duration, 1),
        "Save rule",
        (f) => {
          for (const key in f) f[key] = Number(f[key]);
          if (f.min_price_percent >= f.max_price_percent)
            throw Error("Minimum must be less than maximum.");
          return api("rules", "POST", { crop_id: c.crop_id, ...f });
        },
      );
    }
  });
}

// Combined bids are submitted as totals. The current API stores the unit price by crop.
// FEATURE 7 - Crop Lot Bidding

async function lots(box, live) {
  const rows = await api("lots");

  if (!live()) return;

  box.innerHTML =
    "<p>Unsold and recovered lots appear first. Prices are in BDT/kg.</p>" +

    table(
      [
        "Lot / Crop",
        "Quantity",
        "Price Range",
        "Highest Bid",
        "Total BDT",
        "Deadline",
        "Status",
        "Action"
      ],

      rows.map((r, i) => {
        let button = "";
        let state = escapeHTML(r.status);

        // Buyer can bid on active lots
        if (buyer() && r.status === "In progress") {
          button = action(i, "Bid");
        }

        // UNO can open or reopen auctions
        if (
          uno() &&
          r.uno_id === user.user_id &&
          (r.status === "Ready" || r.status === "Unsold")
        ) {
          button = action(i, r.auction_id ? "Reopen" : "Open");
        }

        // Show bidding history
        if (r.auction_id) {
          button += `
            <button class="light" data-history="${i}">
              Last 5 Bids
            </button>
          `;
        }

        // Show recovered lots
        if (r.recovered && r.status === "In progress") {
          state += "<br>Recovered Lot";
        }

        // Show winner
        if (r.status === "Completed") {
          state += "<br>Winner: " + escapeHTML(r.leader);
        }

        return [
          escapeHTML(r.lot_group) + "<br>" +
          escapeHTML(r.crop_name) + "<br>" +
          escapeHTML(r.grade),

          money(r.quantity) + " " + escapeHTML(r.unit),

          r.auction_id
            ? money(r.min_price) + " – " + money(r.max_price)
            : "—",

          money(r.highest),

          money(r.total),

          r.end_time
  ? `<div>
       ${new Date(r.end_time.replace(" ", "T"))
         .toLocaleString("en-US", {
           day: "numeric",
           month: "short",
           hour: "numeric",
           minute: "2-digit",
           second: "2-digit",
           hour12: true
         })}
       <br>
       <strong class="lot-timer"
               data-index="${i}">
       </strong>
     </div>`
  : "—",

          state,

          button || "—"
        ];
      }),

      "No lots available."
    ) +

    '<div id="lotHistory"></div>';
      // Live auction countdown
  const startTime = Date.now();

  function updateCountdown() {

    if (!live()) return;

    const elapsed = Math.floor(
      (Date.now() - startTime) / 1000
    );

    let running = false;
    let expired = false;

    box.querySelectorAll(".lot-timer").forEach((timer) => {

      const r = rows[timer.dataset.index];

      if (r.status === "Completed") {
        timer.textContent = "Closed";
        timer.style.color = "green";
        return;
      }

      if (r.status === "Unsold") {
        timer.textContent = "Expired";
        timer.style.color = "red";
        return;
      }

      if (r.status !== "In progress") return;

      if (r.remaining_seconds == null) {
        timer.textContent = "Time unavailable";
        return;
      }

      const remaining = Number(r.remaining_seconds) - elapsed;

      if (remaining <= 0) {
        timer.textContent = "Expired";
        timer.style.color = "red";
        expired = true;
        return;
      }

      running = true;

      const hours = Math.floor(remaining / 3600);
      const minutes = Math.floor((remaining % 3600) / 60);
      const seconds = remaining % 60;

      const h = String(hours).padStart(2, "0");
      const m = String(minutes).padStart(2, "0");
      const s = String(seconds).padStart(2, "0");

      timer.textContent =
        hours > 0
          ? `${h}:${m}:${s} remaining`
          : `${m}:${s} remaining`;

      if (remaining <= 30) {
        timer.style.color = "#d62828";
      } else if (remaining <= 60) {
        timer.style.color = "#e67e22";
      } else {
        timer.style.color = "#198754";
      }

    });

    if (expired) {
      setTimeout(() => {
        if (live()) show("lots");
      }, 1000);
    } else if (running) {
      setTimeout(updateCountdown, 1000);
    }
  }

  updateCountdown();

  // Handle bid and open buttons
  bindRows(box, rows, (r) => {
    if (buyer()) {
      bidOnLot(r);
    } else if (uno()) {
      openLot(r);
    }
  });

  // Display latest five bids
  const historyBox = box.querySelector("#lotHistory");

  box.querySelectorAll("[data-history]").forEach((btn) => {
    btn.onclick = async () => {
      const r = rows[btn.dataset.history];

      historyBox.dataset.round = r.auction_id;

      try {
        const bids = await api(
          "lots/" + r.auction_id + "/history"
        );

        if (!live() ||
            historyBox.dataset.round !== String(r.auction_id)) {
          return;
        }

        historyBox.innerHTML =
          "<h3>Latest 5 Bids - " +
          escapeHTML(r.lot_group) +
          "</h3>" +

          table(
            ["Buyer", "Price per kg"],
            bids.map((b) => [
              escapeHTML(b.buyer),
              money(b.price)
            ]),
            "No bids yet."
          );

        historyBox.scrollIntoView({
          behavior: "smooth",
          block: "nearest"
        });

      } catch (err) {
        historyBox.textContent = err.message;
      }
    };
  });
}


// UNO opens a lot auction

function openLot(r) {
  const form = edit(
    "Open Auction - " + r.lot_group,

    `<p>
      Crop: ${escapeHTML(r.crop_name)}<br>
      Quantity: ${money(r.quantity)} kg
    </p>` +

    numberField(
      "base",
      "Base Price per kg (BDT)",
      0.03,
      99999999,
      r.suggested ?? ""
    ) +

    numberField(
      "minutes",
      "Bidding Duration (Minutes)",
      1,
      10080,
      60,
      1
    ) +

    (r.auction_id
      ? "<p>Reopening unsold lot</p>"
      : `<label>
           <input type="checkbox" name="recovered">
           Previously Unsold Crop
         </label>`) +

    "<output></output>",

    "Open Auction",

    (f) => api("lots/open", "POST", {
      lot_group: r.lot_group,
      base: f.base,
      minutes: Number(f.minutes),
      recovered: Boolean(f.recovered)
    })
  );

  // Automatically calculate bidding range
  form.oninput = () => {
    const base = Number(form.elements.base.value);

    const minimum = base * 0.80;
    const maximum = base * 1.20;

    form.querySelector("output").textContent =
      "Bidding Range: " +
      money(minimum) + " – " +
      money(maximum) + " BDT/kg";
  };

  form.oninput();
}


// Buyer places a bid

function bidOnLot(r) {
  const form = edit(
    "Bid on " + r.lot_group,

    `<p>
      Crop: ${escapeHTML(r.crop_name)}<br>
      Quantity: ${money(r.quantity)} kg<br>
      Current Highest: ${money(r.highest)} BDT/kg<br>
      Minimum Next Bid: ${money(r.next)} BDT/kg<br>
      Maximum Bid: ${money(r.max_price)} BDT/kg
    </p>

    <p>
      Minimum increment: ৳1 per kg.<br>
      If less than ৳1 remains, bid the maximum.<br>
      First buyer reaching the maximum wins.
    </p>` +

    numberField(
      "price",
      "Your Bid per kg (BDT)",
      r.next,
      r.max_price,
      r.next
    ) +

    "<output></output>",

    "Place Bid",

    (f) => api("lots/bid", "POST", {
      auction_id: r.auction_id,
      price: f.price
    })
  );

  // Automatically calculate total price
  form.oninput = () => {
    const price = Number(form.elements.price.value);
    const quantity = Number(r.quantity);

    const total = price * quantity;

    form.querySelector("output").textContent =
      "Total Amount: ৳" + money(total);
  };

  form.oninput();
}

// Lot names are stored in inspection rows. A new name creates a group on save.
function lotFields(records, current = "") {
  const names = [...new Set(records.map((r) => r.lot_group).filter((n) => n && n !== "-"))];
  return `<label>Lot name<input name="lot" list="lotNames" maxlength="50" value="${escapeHTML(current)}" autocomplete="off"></label>
    <datalist id="lotNames">${names.map((n) => `<option value="${escapeHTML(n)}"></option>`).join("")}</datalist>
    <p>Select an existing name to join that lot. A new name creates a lot when saved. All batches must have the same crop and grade.</p>
    <output id="lotHint"></output>`;
}
function lotCheck(records, name, crop, grade, skip) {
  const value = name.trim();
  if (!value || value === "-" || value.length > 50)
    throw Error("Enter a lot name of 1–50 characters. A dash means unassigned.");
  const matches = records.filter((r) => r.inspection_id !== skip && norm(r.lot_group) === norm(value));
  if (matches.some((r) => norm(r.crop_name) !== norm(crop) || norm(r.verified_grade) !== norm(grade)))
    throw Error("This lot contains another crop or grade. Choose a different name.");
  return matches[0]?.lot_group || value;
}
function lotPreview(form, records) {
  form.oninput = () => {
    const name = norm(form.elements.lot.value);
    $("lotHint").textContent = !name
      ? ""
      : records.some((r) => norm(r.lot_group) === name)
        ? "Existing lot"
        : "New lot";
  };
  form.oninput();
}
async function inspections(box, live) {
  const records = await api("inspections");
  if (!live()) return;
  box.innerHTML =
    "<p>Use Set lot to move a batch or create a group. The records and lot totals refresh after saving.</p>" +
    table(
      ["Batch", "Date", "Crop", "Officer", "Quantity", "Grade", "Lot", "Remarks", "Action"],
      records.map((r, i) => [
        "#" + Number(r.inspection_id),
        escapeHTML(r.inspection_date),
        escapeHTML(r.crop_name),
        escapeHTML(r.officer_name),
        escapeHTML(r.verified_quantity + " " + r.unit),
        escapeHTML(r.verified_grade),
        escapeHTML(r.lot_group),
        escapeHTML(r.remarks),
        action(i, "Set lot"),
      ]),
    );
  bindRows(box, records, (r) => {
    const old = r.lot_group === "-" ? "" : r.lot_group;
    const form = edit(
      "Assign batch #" + r.inspection_id,
      `<p>${escapeHTML(r.crop_name)} · ${escapeHTML(r.verified_grade)} · ${escapeHTML(r.verified_quantity + " " + r.unit)}</p>` +
        lotFields(records, old),
      "Save assignment",
      async (f) => {
        if (norm(f.lot) === norm(old)) throw Error("Choose a different lot name.");
        const fresh = await api("inspections");
        const name = lotCheck(fresh, f.lot, r.crop_name, r.verified_grade, r.inspection_id);
        const result = await api("inspections/" + r.inspection_id + "/lot", "PATCH", {
          lot_group: name,
        });
        page = "lots";
        return result;
      },
    );
    lotPreview(form, records);
  });
}
async function verification(box, live) {
  const rows = await api("crops-with-rules");
  if (!live()) return;
  box.innerHTML = `<p>Record a verified batch. Lot assignment is optional.</p>
    <button ${rows.length ? "" : "disabled"}>Verify crop</button>`;
  box.querySelector("button").onclick = async () => {
    try {
      const records = await api("inspections");
      if (!live()) return;
      const form = edit(
        "Verify crop",
        `<label>Crop<select name="crop">${rows.map((r, i) => `<option value="${i}">${escapeHTML(r.crop_name + " (" + r.unit + ")")}</option>`).join("")}</select></label>` +
          numberField("qty", "Verified quantity") +
          `<label>Grade<select name="grade"><option>Grade A</option><option>Grade B</option><option>Grade C</option></select></label>` +
          lotFields(records) +
          `<label>Remarks<input name="remarks" maxlength="255"></label>`,
        "Save verification",
        async (f) => {
          const crop = rows[f.crop];
          const lot = f.lot.trim()
            ? lotCheck(await api("inspections"), f.lot, crop.crop_name, f.grade)
            : "";
          return api("inspections", "POST", {
            crop_id: crop.crop_id,
            verified_quantity: +f.qty,
            verified_grade: f.grade,
            lot_group: lot,
            remarks: f.remarks.trim(),
          });
        },
      );
      lotPreview(form, records);
    } catch (e) {
      if (live()) message("notice", e.message);
    }
  };
}

// The bids endpoint has no auction outcomes. Never infer a sale from a flag or deadline.
async function bids(box, live) {
  const all = await api("bids");
  if (!live()) return;
  const tabs = ["All bids", "Suspicious", "Completed"];
  box.innerHTML = `<div class="tabs">${tabs.map((t) => `<button aria-pressed="${t === bidTab}">${t}</button>`).join("")}</div>`;
  if (bidTab === "Completed") {
    box.innerHTML +=
      "<p>Completed sales are unavailable. The current API does not return confirmed winners or completed bids.</p>";
  } else {
    const rows = all.filter((b) => bidTab === "All bids" || yes(b.is_flagged));
    const heads = ["Bid", "Time", "Crop", "Buyer", "Unit price (BDT)", "Review", "Reason"];
    if (uno()) heads.push("Action");
    box.innerHTML += table(
      heads,
      rows.map((b, i) => {
        const flagged = yes(b.is_flagged);
        const row = [
          "#" + Number(b.bid_id),
          escapeHTML(b.bid_time),
          escapeHTML(b.crop_name),
          escapeHTML(b.buyer_name),
          money(b.bid_amount),
          flagged ? tag("Flagged", "warn") : tag("Normal", "good"),
          escapeHTML(b.flag_reason),
        ];
        if (uno()) row.push(action(i, flagged ? "Clear flag" : "Flag"));
        return row;
      }),
      "No matching bids.",
    );
    bindRows(box, rows, (b) => {
      const flag = !yes(b.is_flagged);
      edit(
        "Review bid #" + b.bid_id,
        flag
          ? '<label>Reason<input name="reason" required maxlength="255"></label>'
          : "<p>Remove the suspicious flag from this bid?</p>",
        flag ? "Flag bid" : "Clear flag",
        (f) => {
          if (flag && !f.reason.trim()) throw Error("Enter a reason.");
          return api("bids/" + b.bid_id + "/flag", "PATCH", {
            is_flagged: flag,
            flag_reason: f.reason?.trim() || "",
          });
        },
      );
    });
  }
  box.querySelectorAll(".tabs button").forEach(
    (btn) =>
      (btn.onclick = () => {
        bidTab = btn.textContent;
        show("bids");
      }),
  );
}

async function prices(box, live) {
  const rows = await api("price-comparison");
  if (!live()) return;
  box.innerHTML =
    "<p>Historical averages use submitted bids in BDT per unit.</p>" +
    table(
      ["Crop", "Unit", "Reference", "Average bid", "Min – max", "Bids", "Average vs reference"],
      rows.map((r) => [
        escapeHTML(r.crop_name),
        escapeHTML(r.unit),
        money(r.current_ref_price),
        +r.total_bids ? money(r.avg_bid_price) : "—",
        +r.total_bids ? money(r.min_bid_price) + " – " + money(r.max_bid_price) : "—",
        Number(r.total_bids),
        +r.total_bids ? Number(r.avg_vs_ref_pct) + "%" : "—",
      ]),
    );
  if (!rows.length) return;
  box.insertAdjacentHTML(
    "beforeend",
    `<label>Price timeline<select id="timeline">${rows
      .map((r) => `<option value="${Number(r.crop_id)}">${escapeHTML(r.crop_name)}</option>`)
      .join("")}</select></label>`,
  );
  if (rows.some((r) => String(r.crop_id) === selectedCrop)) $("timeline").value = selectedCrop;
  selectedCrop = $("timeline").value;
  $("timeline").onchange = (e) => {
    selectedCrop = e.target.value;
    show("prices");
  };
  card("Price Timeline", async (area, current) => {
    const data = await api("price-history/" + selectedCrop);
    if (!current()) return;
    area.innerHTML =
      "<h3>Daily bids</h3>" +
      table(
        ["Date", "Bids", "Minimum", "Average", "Maximum"],
        data.daily_bids.map((d) => [
          escapeHTML(d.bid_date),
          Number(d.bid_count),
          money(d.min_bid),
          money(d.avg_bid),
          money(d.max_bid),
        ]),
      ) +
      "<h3>UNO reference prices</h3>" +
      table(
        ["Effective date", "Reference", "Allowed range", "UNO", "Status"],
        data.rule_history.map((r) => [
          escapeHTML(r.effective_date),
          money(r.reference_price),
          Number(r.min_price_percent) + "% – " + Number(r.max_price_percent) + "%",
          escapeHTML(r.uno_name),
          yes(r.is_active) ? tag("Active", "good") : "Historical",
        ]),
      );
  });
}
async function reports(box, live) {
  const data = await api("reports/market?category=" + encodeURIComponent(category));
  if (!live()) return;
  const s = data.summary;
  box.innerHTML =
    `<div class="bar"><label>Crop category<select id="category">${["All", ...data.categories]
      .map((c) => `<option>${escapeHTML(c)}</option>`)
      .join(
        "",
      )}</select></label><button id="csv" ${data.crop_report.length ? "" : "disabled"}>Download CSV</button></div>` +
    table(
      ["Crops", "Supply (kg)", "Bids", "Flagged", "Estimated value (BDT)"],
      [
        [
          Number(s.total_crops),
          Number(s.total_supply),
          Number(s.total_bids),
          Number(s.flagged_bids),
          money(s.estimated_market_value),
        ],
      ],
    ) +
    "<h3>Supply, demand & prices</h3>" +
    table(
      [
        "Crop",
        "Category",
        "Supply",
        "Batches / lots",
        "Bids / buyers",
        "Demand",
        "Ref / avg / max",
        "Spread",
        "Value (BDT)",
      ],
      data.crop_report.map((r) => [
        escapeHTML(r.crop_name),
        escapeHTML(r.category),
        escapeHTML(r.total_supply + " " + r.unit),
        Number(r.verified_batches) + " / " + Number(r.active_lots),
        Number(r.total_bids) + " / " + Number(r.unique_buyers),
        escapeHTML(r.demand_level),
        [r.reference_price, r.avg_bid_price, r.max_bid_price].map(money).join(" / "),
        money(r.price_spread),
        money(r.estimated_value),
      ]),
    ) +
    "<h3>All categories</h3><p>Category totals and payments cover the whole market regardless of the filter.</p>" +
    table(
      ["Category", "Crops", "Supply (kg)", "Bids", "Average bid", "Value (BDT)"],
      data.category_summary.map((c) => [
        escapeHTML(c.category),
        Number(c.crop_count),
        Number(c.total_supply),
        Number(c.total_bids),
        money(c.avg_bid_price),
        money(c.estimated_value),
      ]),
    ) +
    `<p>Paid: ${money(s.paid_payments)} BDT · Pending: ${money(s.pending_payments)} BDT</p>`;
  $("category").value = category;
  $("category").onchange = (e) => {
    category = e.target.value;
    show("reports");
  };
  $("csv").onclick = () => downloadReportCSV(data.crop_report);
}
function downloadReportCSV(rows) {
  const keys = [
    "crop_name",
    "category",
    "unit",
    "verified_batches",
    "total_supply",
    "active_lots",
    "total_bids",
    "unique_buyers",
    "demand_level",
    "reference_price",
    "avg_bid_price",
    "min_bid_price",
    "max_bid_price",
    "price_spread",
    "estimated_value",
  ];
  function quote(value) {
    let text = String(value ?? "");
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  const lines = [keys.join(","), ...rows.map((r) => keys.map((k) => quote(r[k])).join(","))];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "agribid_market_report.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

api("me")
  .then(start)
  .catch((e) => {
    if (e.message !== "Please sign in.") message("msg", e.message);
  });
