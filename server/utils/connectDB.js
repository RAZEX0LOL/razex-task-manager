import mongoose from "mongoose";

const dbConnection = async (mongodbUri) => {
  try {
    await mongoose.connect(mongodbUri);

    console.log("Database Connected");
  } catch (error) {
    console.error("Database connection failed", error);
    throw error;
  }
};

export default dbConnection;
