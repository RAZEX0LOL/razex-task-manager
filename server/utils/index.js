import jwt from "jsonwebtoken";

// pv (password version) - метка смены пароля. Она кладется в сам токен,
// потому что iat округляется до секунды: токен, выпущенный до смены пароля,
// и токен, выпущенный сразу после, в пределах одной секунды по iat
// неразличимы, и отзыв по времени работал бы ненадежно.
const getPasswordVersion = (passwordChangedAt) =>
  passwordChangedAt ? new Date(passwordChangedAt).getTime() : 0;

const createJWT = (res, userId, passwordChangedAt) => {
  const token = jwt.sign(
    { userId, pv: getPasswordVersion(passwordChangedAt) },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    }
  );

  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict", // Prevent CSRF attacks
    maxAge: 1 * 24 * 60 * 60 * 1000, // 1 days
  });
};

export { getPasswordVersion };
export default createJWT;
