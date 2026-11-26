import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/database.js";
import login from "./routes/login.js"
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.use(login);


// Khởi động server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server dang chay tai http://localhost:${PORT}`);
});