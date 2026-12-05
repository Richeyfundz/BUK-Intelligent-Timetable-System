
const loginForm = document.getElementById("loginForm");

if (loginForm) {
  loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;
    const role = document.getElementById("loginRole").value;

    if (!username || !password) {
      alert("Please enter your username and password.");
      return;
    }

    try {
      const response = await fetch(
        "https://buk-itms-backend.onrender.com/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ username, password, role }),
        }
      );

      const data = await response.json();

      if (response.ok && data.success && data.token && data.user) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        localStorage.setItem("loggedIn", "true");
        localStorage.setItem("username", data.user.username || username);

        alert("Login Successful!");

        if (data.user.role === "Lecturer") {
          window.location.href = "pages/lecturer-dashboard.html";
        } else {
          window.location.href = "pages/dashboard.html";
        }
      } else {
        alert(
          data.message ||
          data.error ||
          data.msg ||
          "Invalid username or password."
        );
      }
    } catch (error) {
      alert("Unable to connect to the server. Please try again.");
    }
  });
}


// Lecturer registration
const registerForm = document.getElementById("registerForm");

if (registerForm) {
  registerForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    const staff_id = document.getElementById("staffId").value.trim();
    const email = document.getElementById("lecturerEmail").value.trim();
    const username = document.getElementById("registerUsername").value.trim();
    const password = document.getElementById("registerPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    if (!staff_id || !email || !username || !password || !confirmPassword) {
      alert("Please complete all registration fields.");
      return;
    }

    if (password.length < 8) {
      alert("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      alert("Passwords do not match.");
      return;
    }

    try {
      const response = await fetch(
        "https://buk-itms-backend.onrender.com/api/auth/register-lecturer",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            staff_id,
            email,
            username,
            password,
            confirmPassword,
          }),
        }
      );

      const data = await response.json();

      if (response.ok && data.success) {
        alert(data.message || "Registration successful. You can now log in.");

        registerForm.reset();

        document.getElementById("registrationSection").style.display = "none";
        document.getElementById("loginSection").style.display = "block";
        document.getElementById("loginRole").value = "Lecturer";
      } else {
        alert(data.message || "Lecturer registration failed.");
      }
    } catch (error) {
      alert("Unable to connect to the server. Please try again.");
    }
  });
}


// Switch between login and registration
const showRegistration = document.getElementById("showRegistration");
const showLogin = document.getElementById("showLogin");

if (showRegistration) {
  showRegistration.addEventListener("click", () => {
    document.getElementById("loginSection").style.display = "none";
    document.getElementById("registrationSection").style.display = "block";
  });
}

if (showLogin) {
  showLogin.addEventListener("click", () => {
    document.getElementById("registrationSection").style.display = "none";
    document.getElementById("loginSection").style.display = "block";
  });
}


// Show / Hide Password
const togglePassword = document.getElementById("togglePassword");

if (togglePassword) {
  togglePassword.addEventListener("click", () => {
    const passwordInput = document.getElementById("password");

    if (passwordInput.type === "password") {
      passwordInput.type = "text";
      togglePassword.innerHTML =
        '<i class="bi bi-eye-slash-fill"></i>';
    } else {
      passwordInput.type = "password";
      togglePassword.innerHTML =
        '<i class="bi bi-eye-fill"></i>';
    }
  });
}
