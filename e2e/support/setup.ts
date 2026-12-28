import { disconnect, takeSnapshot } from "./db";

export default async () => {
  await takeSnapshot();
  disconnect();
};
