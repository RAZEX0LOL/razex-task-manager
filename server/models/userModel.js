import bcrypt from "bcryptjs";
import mongoose, { Schema } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    title: { type: String, required: true },
    role: { type: String, required: true },
    skills: [
      {
        name: { type: String, required: true },
        level: {
          type: String,
          enum: ["junior", "middle", "senior", "expert"],
          default: "middle",
        },
      },
    ],
    capacity: { type: Number, default: 5, min: 1, max: 20 },
    // Недельная ёмкость в часах — база для расчёта загрузки по трудоёмкости.
    weeklyCapacityHours: { type: Number, default: 40, min: 1, max: 80 },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    isAdmin: { type: Boolean, default: false },
    systemRole: {
      type: String,
      enum: ["admin", "manager", "employee", "client"],
      default: "employee",
    },
    isActive: { type: Boolean, default: true },
    passwordChangedAt: { type: Date },
    // Временный пароль: до его замены пользователь не допускается к работе.
    mustChangePassword: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) {
    return next();
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);

  // Метка используется для отзыва ранее выданных JWT: токены, подписанные
  // с прошлым значением, перестают действовать.
  if (!this.isNew) {
    this.passwordChangedAt = new Date();
  }

  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
