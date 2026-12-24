(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const form = $("bookingForm");
  const dateInput = $("appointmentDate");
  const timeInput = $("appointmentTime");
  const slotGrid = $("slotGrid");
  const slotStatus = $("slotStatus");
  const bookingStatus = $("bookingStatus");
  const submitButton = $("submitBooking");

  const chatMessages = $("chatMessages");
  const chatInput = $("chatInput");
  const sendChat = $("sendChat");
  const chatStatus = $("chatStatus");

  const chatInputArea = $("chatInputArea");
  const chatSuggestions = $("chatSuggestions");
  const endChatButton = $("endChatButton");
  const chatReviewPanel = $("chatReviewPanel");
  const chatRatingContent = $("chatRatingContent");
  const chatRatingLabel = $("chatRatingLabel");
  const chatReviewStatus = $("chatReviewStatus");
  const submitChatReview = $("submitChatReview");
  const skipChatReview = $("skipChatReview");

  const ratingButtons = document.querySelectorAll("[data-chat-rating]");

  if (
    !form ||
    !dateInput ||
    !chatMessages ||
    !chatInput ||
    !sendChat ||
    !chatInputArea ||
    !chatSuggestions ||
    !endChatButton ||
    !chatReviewPanel ||
    !chatRatingContent ||
    !chatRatingLabel ||
    !chatReviewStatus ||
    !submitChatReview ||
    !skipChatReview ||
    ratingButtons.length !== 5
  ) {
    console.error("Glow Beauty AI: Required page elements are missing.");
    return;
  }

  const pad = n => String(n).padStart(2, "0");

  const now = new Date();

  const today =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  dateInput.min = today;

  let selectedSlot = "";
  let chatHistory = [];
  let chatBusy = false;
  let chatEnded = false;
  let selectedRating = 0;
  let reviewSubmitted = false;

  // Preserve the original welcome message for New Chat.
  const welcomeMessage = chatMessages.firstElementChild
    ? chatMessages.firstElementChild.cloneNode(true)
    : null;

  // ---------------------------------
  // NEW CHAT BUTTON
  // ---------------------------------

  const newChatButton = document.createElement("button");

  newChatButton.type = "button";
  newChatButton.textContent = "Start New Chat";
  newChatButton.className = endChatButton.className;
  newChatButton.style.display = "none";
  newChatButton.style.marginTop = "12px";

  chatReviewPanel.appendChild(newChatButton);

  // ---------------------------------
  // APPOINTMENT AVAILABILITY
  // ---------------------------------

  function formatTime(value) {
    const [hour, minute] = value.split(":").map(Number);
    const suffix = hour >= 12 ? "PM" : "AM";

    return `${hour % 12 || 12}:${pad(minute)} ${suffix}`;
  }

  async function loadSlots() {
    selectedSlot = "";
    timeInput.value = "";

    slotGrid.innerHTML = "";
    slotStatus.textContent = "";

    const date = dateInput.value;

    if (!date) {
      slotGrid.textContent = "Choose a date to view slots.";
      return;
    }

    slotGrid.textContent = "Checking availability...";

    try {
      const response = await fetch(
        `/api/availability?date=${encodeURIComponent(date)}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !Array.isArray(result.slots)) {
        throw new Error(result.error || "Unable to load slots.");
      }

      slotGrid.innerHTML = "";

      result.slots.forEach(slot => {
        const start = String(slot.slot_start).slice(0, 5);
        const end = String(slot.slot_end).slice(0, 5);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "slot";
        button.textContent =
          `${formatTime(start)} – ${formatTime(end)}`;

        if (slot.slot_status === "available") {
          button.classList.add("available");

          button.addEventListener("click", () => {
            document.querySelectorAll(".slot.selected")
              .forEach(item => item.classList.remove("selected"));

            button.classList.add("selected");

            selectedSlot = start;
            timeInput.value = start;

            slotStatus.textContent =
              `Selected: ${formatTime(start)} – ${formatTime(end)}`;
          });

        } else {
          button.classList.add("unavailable");
          button.disabled = true;
        }

        slotGrid.appendChild(button);
      });

      if (!result.slots.length) {
        slotGrid.textContent = "No slots available for this date.";
      }

    } catch (error) {
      slotGrid.textContent =
        "Unable to load availability. Please try again.";

      slotStatus.textContent = error.message;
      console.error("Availability error:", error);
    }
  }

  dateInput.addEventListener("change", loadSlots);

  // ---------------------------------
  // APPOINTMENT SUBMISSION
  // ---------------------------------

  function bookingMessage(message, type) {
    bookingStatus.textContent = message;

    bookingStatus.className =
      "text-sm text-center " +
      (type === "error"
        ? "text-red-600"
        : type === "success"
          ? "text-green-700"
          : "text-gray-600");
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const data = new FormData(form);

    if (String(data.get("website") || "").trim()) {
      bookingMessage("Invalid request.", "error");
      return;
    }

    if (!selectedSlot) {
      bookingMessage("Please select an available time slot.", "error");
      return;
    }

    const payload = {
      full_name: String(data.get("full_name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      phone: String(data.get("phone") || "").trim(),
      service_name: String(data.get("service_name") || "").trim(),
      appointment_date: dateInput.value,
      appointment_time: selectedSlot,
      notes: String(data.get("notes") || "").trim()
    };

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
      const response = await fetch("/api/book", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        if (response.status === 409) {
          await loadSlots();
        }

        throw new Error(
          result.message || "Unable to submit appointment."
        );
      }

      const bookingReference = result.booking_reference;

      form.reset();
      dateInput.min = today;
      selectedSlot = "";

      slotGrid.textContent = "Choose a date to view slots.";
      slotStatus.textContent = "";

      if (bookingReference) {
        bookingMessage(
          `Your appointment request has been received. Your private Booking Reference is: ${bookingReference}. Save this reference and share it with our AI Concierge to check your appointment status.`,
          "success"
        );
      } else {
        bookingMessage(
          "Your appointment request has been received. Please contact the clinic for your booking reference.",
          "success"
        );
      }

    } catch (error) {
      bookingMessage(error.message, "error");

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Submit Appointment Request";
    }
  });

  // ---------------------------------
  // AI CONCIERGE
  // ---------------------------------

  function addMessage(message, sender) {
    const bubble = document.createElement("div");

    bubble.className =
      sender === "user"
        ? "bubble user-bubble"
        : "bubble ai-bubble";

    bubble.textContent = message;

    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function sendMessage() {
    const message = chatInput.value.trim();

    if (!message || chatBusy || chatEnded) return;

    chatBusy = true;
    sendChat.disabled = true;

    addMessage(message, "user");

    chatInput.value = "";
    chatStatus.textContent = "Glow Beauty AI is thinking...";

    chatHistory.push({
      role: "user",
      content: message
    });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: chatHistory.slice(-12)
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.reply) {
        throw new Error(
          result.error || "AI service is temporarily unavailable."
        );
      }

      chatHistory.push({
        role: "assistant",
        content: result.reply
      });

      addMessage(result.reply, "assistant");
      chatStatus.textContent = "";

    } catch (error) {
      chatHistory.pop();

      addMessage(
        error.message ||
          "Unable to connect to the AI service. Please try again.",
        "assistant"
      );

      chatStatus.textContent = "Message could not be sent.";
      console.error("AI Concierge error:", error);

    } finally {
      chatBusy = false;
      sendChat.disabled = false;

      if (!chatEnded) {
        chatInput.focus();
      }
    }
  }

  sendChat.addEventListener("click", sendMessage);

  chatInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });

  document.querySelectorAll(".chat-suggestion").forEach(button => {
    button.addEventListener("click", () => {
      if (chatEnded) return;

      chatInput.value = button.dataset.question || "";
      sendMessage();
    });
  });

  // ---------------------------------
  // CUSTOMER CHAT RATING
  // ---------------------------------

  const ratingLabels = {
    1: "Poor",
    2: "Below average",
    3: "Average",
    4: "Good",
    5: "Excellent"
  };

  function finishChat() {
    if (chatBusy || chatEnded) return;

    chatEnded = true;

    chatInputArea.style.display = "none";
    chatSuggestions.style.display = "none";
    endChatButton.style.display = "none";

    chatStatus.textContent = "";

    chatReviewPanel.hidden = false;
    newChatButton.style.display = "inline-block";

    chatReviewPanel.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }

  endChatButton.addEventListener("click", finishChat);

  ratingButtons.forEach(button => {
    button.addEventListener("click", () => {
      if (reviewSubmitted) return;

      selectedRating = Number(button.dataset.chatRating);

      ratingButtons.forEach(star => {
        const value = Number(star.dataset.chatRating);
        const isSelected = value <= selectedRating;

        star.classList.toggle("selected", isSelected);

        star.setAttribute(
          "aria-pressed",
          String(value === selectedRating)
        );
      });

      chatRatingLabel.textContent = ratingLabels[selectedRating];

      submitChatReview.disabled = false;
      chatReviewStatus.textContent = "";
    });
  });

  submitChatReview.addEventListener("click", async () => {
    if (!selectedRating || reviewSubmitted) return;

    submitChatReview.disabled = true;

    chatReviewStatus.textContent = "Submitting your rating...";

    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          rating: selectedRating
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            "Unable to submit your rating. Please try again."
        );
      }

      reviewSubmitted = true;

      chatRatingContent.style.display = "none";

      chatReviewStatus.textContent =
        "Thank you for sharing your experience with Glow Beauty AI!";

    } catch (error) {
      chatReviewStatus.textContent =
        error.message ||
        "Unable to submit your rating. Please try again.";

      submitChatReview.disabled = false;
    }
  });

  skipChatReview.addEventListener("click", () => {
    if (reviewSubmitted) return;

    chatRatingContent.style.display = "none";

    chatReviewStatus.textContent =
      "Thank you for chatting with Glow Beauty AI!";
  });

  // ---------------------------------
  // START NEW CHAT
  // ---------------------------------

  function startNewChat() {
    if (chatBusy) return;

    // Reset conversation history.
    chatHistory = [];
    chatEnded = false;
    selectedRating = 0;

    // Restore the original welcome message.
    chatMessages.innerHTML = "";

    if (welcomeMessage) {
      chatMessages.appendChild(welcomeMessage.cloneNode(true));
    }

    // Reset chat input and status.
    chatInput.value = "";
    chatStatus.textContent = "";

    // Restore chat controls.
    chatInputArea.style.display = "";
    chatSuggestions.style.display = "";
    endChatButton.style.display = "";
    sendChat.disabled = false;

    // Reset the review panel.
    chatReviewPanel.hidden = true;
    chatRatingContent.style.display = "";
    chatReviewStatus.textContent = "";
    chatRatingLabel.textContent = "";

    ratingButtons.forEach(button => {
      button.classList.remove("selected");
      button.setAttribute("aria-pressed", "false");
    });

    submitChatReview.disabled = false;

    // Hide New Chat until the next conversation ends.
    newChatButton.style.display = "none";

    chatInput.focus();
  }

  newChatButton.addEventListener("click", startNewChat);

  console.log(
    "Glow Beauty AI: Booking, AI Concierge, Chat Reviews and New Chat initialized."
  );

})();
