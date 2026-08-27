import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, 
    signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getDatabase, ref, set, get, child, push, onChildAdded } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBeRFED1MQmJUrqDCL3c0DBBLQuC5qaQU",
    authDomain: "myppphfgg.firebaseapp.com",
    databaseURL: "https://myppphfgg-default-rtdb.firebaseio.com",
    projectId: "myppphfgg",
    storageBucket: "myppphfgg.appspot.com",
    messagingSenderId: "770434269900",
    appId: "1:770434269900:web:157850f90347bbcd38b869",
    measurementId: "G-DZ1R0TMV53"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

// عناصر الواجهة
const authScreen = document.getElementById("auth-screen");
const chatScreen = document.getElementById("chat-screen");
const loginBtn = document.getElementById("login-btn");
const registerBtn = document.getElementById("register-btn");
const googleLoginBtn = document.getElementById("google-login-btn");
const logoutBtn = document.getElementById("logout-btn");

const emailInput = document.getElementById("auth-email");
const passwordInput = document.getElementById("auth-password");
const nameInput = document.getElementById("auth-name");
const phoneInput = document.getElementById("auth-phone");

let currentUser = null;
let activeChatUserId = null;

// التحقق من LocalStorage أو حالة المصادقة
onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        localStorage.setItem("userUID", user.uid);
        authScreen.style.display = "none";
        chatScreen.style.display = "flex";
        document.getElementById("current-username").textContent = user.displayName || user.email;
        loadAllUsers();
    } else {
        const savedUID = localStorage.getItem("userUID");
        if (!savedUID) {
            authScreen.style.display = "flex";
            chatScreen.style.display = "none";
        }
    }
});

// تسجيل حساب جديد
registerBtn.addEventListener("click", async () => {
    try {
        const res = await createUserWithEmailAndPassword(auth, emailInput.value, passwordInput.value);
        const user = res.user;
        // حفظ بيانات المستخدم الإضافية في قاعدة البيانات (لتسهيل البحث عنه بالرقم والاسم)
        await set(ref(db, 'users/' + user.uid), {
            uid: user.uid,
            name: nameInput.value || "مستخدم",
            email: emailInput.value,
            phone: phoneInput.value || "بدون رقم"
        });
        alert("تم إنشاء الحساب بنجاح!");
    } catch (error) {
        alert("خطأ: " + error.message);
    }
});

// تسجيل الدخول بالبريد وكلمة المرور
loginBtn.addEventListener("click", async () => {
    try {
        await signInWithEmailAndPassword(auth, emailInput.value, passwordInput.value);
    } catch (error) {
        alert("خطأ في تسجيل الدخول: " + error.message);
    }
});

// تسجيل الدخول بجوجل
googleLoginBtn.addEventListener("click", async () => {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;
        await set(ref(db, 'users/' + user.uid), {
            uid: user.uid,
            name: user.displayName,
            email: user.email,
            phone: user.phoneNumber || "بدون رقم"
        });
    } catch (error) {
        alert("خطأ في تسجيل جوجل: " + error.message);
    }
});

// تسجيل الخروج
logoutBtn.addEventListener("click", () => {
    signOut(auth).then(() => {
        localStorage.removeItem("userUID");
        location.reload();
    });
});

// تحميل قائمة المستخدمين المتاحين للبحث والدردشة
async function loadAllUsers(searchQuery = "") {
    const usersListContainer = document.getElementById("users-list");
    usersListContainer.innerHTML = "";
    
    const dbRef = ref(db);
    const snapshot = await get(child(dbRef, 'users'));
    if (snapshot.exists()) {
        snapshot.forEach((childSnapshot) => {
            const userData = childSnapshot.val();
            if (userData.uid === currentUser.uid) return; // لا تظهر نفسك

            // فلترة البحث بالاسم أو رقم التليفون
            if (searchQuery && !userData.name.includes(searchQuery) && !userData.phone.includes(searchQuery)) {
                return;
            }

            const div = document.createElement("div");
            div.classList.add("user-item");
            div.innerHTML = `
                <span class="u-name">${userData.name}</span>
                <span class="u-phone">📞 ${userData.phone}</span>
            `;
            div.addEventListener("click", () => startChatWith(userData));
            usersListContainer.appendChild(div);
        });
    }
}

// شريط البحث
document.getElementById("search-input").addEventListener("input", (e) => {
    loadAllUsers(e.target.value.trim());
});

// فتح نافذة الدردشة مع شخص معين
function startChatWith(user) {
    activeChatUserId = user.uid;
    document.getElementById("chat-with-title").textContent = `محادثة مع: ${user.name}`;
    document.getElementById("chat-input-area").style.display = "flex";
    document.getElementById("messages").innerHTML = "";
    
    // جلب الرسائل الخاصة بين الطرفين (يمكن دمج الـ UIDs لإنشاء معرف فريد للغرفة)
    const chatId = [currentUser.uid, user.uid].sort().join('_');
    
    onChildAdded(ref(db, `chats/${chatId}`), (data) => {
        const msg = data.val();
        const div = document.createElement("div");
        div.classList.add("message");
        div.classList.add(msg.sender === currentUser.uid ? "outgoing" : "incoming");
        div.textContent = msg.text;
        document.getElementById("messages").appendChild(div);
        document.getElementById("messages").scrollTop = document.getElementById("messages").scrollHeight;
    });
}

// إرسال رسالة في الشات الخاص
document.getElementById("sendBtn").addEventListener("click", sendMessage);
document.getElementById("messageInput").addEventListener("keypress", (e) => {
    if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
    const text = document.getElementById("messageInput").value.trim();
    if (text === "" || !activeChatUserId) return;

    const chatId = [currentUser.uid, activeChatUserId].sort().join('_');
    push(ref(db, `chats/${chatId}`), {
        sender: currentUser.uid,
        text: text,
        timestamp: Date.now()
    });

    document.getElementById("messageInput").value = "";
}

