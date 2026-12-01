
(() => {
  "use strict";

  const client = window.glowSupabaseClient;
  const ADMIN_USER_ID = "f28c8ccc-6aeb-46db-b388-a1238030544d";

  const list = document.getElementById("appointmentList");
  const status = document.getElementById("appointmentStatus");
  const total = document.getElementById("appointmentTotal");
  const pending = document.getElementById("appointmentPending");
  const refresh = document.getElementById("refreshAppointments");

  if (!client || !list || !status || !total || !pending || !refresh) {
    console.error("Appointment dashboard initialization failed.");
    return;
  }

  let userId = null;
  let userRole = null;
  let loading = false;

  function showMessage(message, isError = false) {
    list.replaceChildren();
    const p = document.createElement("p");
    p.className = isError
      ? "text-sm text-red-600 py-4"
      : "text-sm text-gray-500 py-4";
    p.textContent = message;
    list.appendChild(p);
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function formatTime(value) {
    if (!value) return "Time unavailable";

    const [hours, minutes] = String(value).split(":");
    const hour = Number(hours);

    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return value;

    return `${hour % 12 || 12}:${minutes || "00"} ${hour >= 12 ? "PM" : "AM"}`;
  }

  async function updateAppointment(appointment, newStatus, button) {
    if (!appointment.id || button.disabled) return;

    button.disabled = true;
    button.textContent = "Updating...";

    try {
      if (userId === ADMIN_USER_ID) {
        const { data, error } = await client
          .from("appointments")
          .update({ status: newStatus })
          .eq("id", appointment.id)
          .select("id")
          .single();

        if (error) throw error;
        if (!data) throw new Error("Appointment was not updated.");

      } else if (userRole === "staff") {
        const { data, error } = await client.rpc(
          "staff_update_appointment_status",
          {
            p_appointment_id: appointment.id,
            p_status: newStatus
          }
        );

        if (error) throw error;
        if (data === false) {
          throw new Error("Appointment status update was rejected.");
        }

      } else {
        throw new Error("You are not authorised to update appointments.");
      }

      status.textContent = "Appointment status updated successfully.";
      await loadAppointments();

    } catch (error) {
      console.error("Appointment status update failed:", error);
      status.textContent = error.message || "Could not update appointment.";
      button.disabled = false;
      button.textContent = newStatus === "confirmed"
        ? "Confirm"
        : newStatus === "cancelled"
          ? "Cancel"
          : "Mark Completed";
    }
  }

  function addActionButton(container, appointment, newStatus, label, style) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = style + " rounded-lg px-4 py-2 text-xs font-semibold";

    button.addEventListener("click", () => {
      updateAppointment(appointment, newStatus, button);
    });

    container.appendChild(button);
  }

  function renderAppointments(records, isAdmin) {
    list.replaceChildren();

    total.textContent = String(records.length);
    pending.textContent = String(
      records.filter(item => item.status === "pending").length
    );

    if (!records.length) {
      showMessage("No appointment requests found.");
      return;
    }

    records.forEach(appointment => {
      const card = document.createElement("div");
      card.className = "bg-white border border-gray-100 rounded-xl p-4 space-y-3";

      const top = document.createElement("div");
      top.className = "flex items-start justify-between gap-3";

      const details = document.createElement("div");
      details.className = "min-w-0";

      const customer = document.createElement("p");
      customer.className = "text-sm font-semibold text-gray-900";
      customer.textContent = appointment.customer_name || "Customer";

      const service = document.createElement("p");
      service.className = "text-sm text-gray-600 mt-1";
      service.textContent = appointment.service_name || "Service not specified";

      details.append(customer, service);

      const badge = document.createElement("span");
      badge.className = "shrink-0 text-xs font-semibold rounded-full px-3 py-1 bg-yellow-50 text-yellow-800";
      badge.textContent = appointment.status || "unknown";

      top.append(details, badge);
      card.appendChild(top);

      const dateTime = document.createElement("p");
      dateTime.className = "text-xs text-gray-500";
      dateTime.textContent =
        `${formatDate(appointment.appointment_date)} · ${formatTime(appointment.appointment_time)}`;

      card.appendChild(dateTime);

      if (isAdmin && appointment.notes) {
        const notes = document.createElement("p");
        notes.className = "text-xs text-gray-500 border-t border-gray-100 pt-3";
        notes.textContent = `Notes: ${appointment.notes}`;
        card.appendChild(notes);
      }

      const actions = document.createElement("div");
      actions.className = "flex flex-wrap gap-2 pt-2 border-t border-gray-100";

      if (appointment.status === "pending") {
        addActionButton(
          actions, appointment, "confirmed", "Confirm",
          "bg-black text-white"
        );

        addActionButton(
          actions, appointment, "cancelled", "Cancel",
          "bg-red-50 text-red-700"
        );

      } else if (appointment.status === "confirmed") {
        addActionButton(
          actions, appointment, "completed", "Mark Completed",
          "bg-black text-white"
        );

        addActionButton(
          actions, appointment, "cancelled", "Cancel",
          "bg-red-50 text-red-700"
        );
      }

      if (actions.children.length) {
        card.appendChild(actions);
      }

      list.appendChild(card);
    });
  }

  async function loadAppointments() {
    if (loading || !userId) return;

    loading = true;
    refresh.disabled = true;
    status.textContent = "Fetching appointment records...";

    try {
      const isAdmin = userId === ADMIN_USER_ID;
      let records = [];

      if (isAdmin) {
        const { data, error } = await client
          .from("appointments")
          .select("id, customer_id, service_name, appointment_date, appointment_time, status, notes")
          .order("appointment_date", { ascending: true })
          .order("appointment_time", { ascending: true });

        if (error) throw error;

        records = data || [];

        const customerIds = [
          ...new Set(records.map(item => item.customer_id).filter(Boolean))
        ];

        let customerNames = {};

        if (customerIds.length) {
          const { data: customers, error: customerError } = await client
            .from("customers")
            .select("id, full_name")
            .in("id", customerIds);

          if (customerError) throw customerError;

          customerNames = Object.fromEntries(
            (customers || []).map(customer => [
              customer.id,
              customer.full_name
            ])
          );
        }

        records = records.map(item => ({
          ...item,
          customer_name: customerNames[item.customer_id] || "Customer"
        }));

      } else if (userRole === "staff") {
        const { data, error } = await client.rpc("staff_list_appointments");

        if (error) throw error;

        records = (data || []).map(item => ({
          ...item,
          id: item.id || item.appointment_id,
          customer_name: item.customer_name || "Customer"
        }));

      } else {
        throw new Error("This account is not authorised to view appointments.");
      }

      renderAppointments(records, isAdmin);
      status.textContent = `Showing ${records.length} appointment record(s).`;

    } catch (error) {
      console.error("Appointment loading failed:", error);
      showMessage(error.message || "Could not load appointment records.", true);
      total.textContent = "Unavailable";
      pending.textContent = "Unavailable";
      status.textContent = "Appointment database query failed.";

    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  function applySession(session) {
    const user = session?.user;

    if (!user) {
      userId = null;
      userRole = null;
      total.textContent = "—";
      pending.textContent = "—";
      showMessage("Sign in to view appointment records.");
      status.textContent = "";
      return;
    }

    userId = user.id;
    userRole = user.app_metadata?.role || null;
    loadAppointments();
  }

  refresh.addEventListener("click", loadAppointments);

  client.auth.onAuthStateChange((event, session) => {
    if (["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "SIGNED_OUT"].includes(event)) {
      applySession(session);
    }
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Session check failed:", error);
      status.textContent = "Could not verify login session.";
      return;
    }

    if (!userId && data.session) applySession(data.session);
  });
})();
