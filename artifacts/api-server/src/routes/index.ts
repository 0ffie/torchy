import { Router, type IRouter } from "express";
import healthRouter from "./health";
import aiRouter from "./ai";
import authRouter from "./auth";
import profileRouter from "./profile";
import requestsRouter from "./requests";
import offersRouter from "./offers";
import jobsRouter from "./jobs";
import businessesRouter from "./businesses";
import messagesRouter from "./messages";
import notificationsRouter from "./notificationsRouter";
import devicesRouter from "./devices";
import uploadRouter from "./upload";
import paymentsRouter from "./payments";
import ratingsRouter from "./ratings";

const router: IRouter = Router();

router.use(healthRouter);
router.use(aiRouter);
router.use(authRouter);
router.use(profileRouter);
router.use(requestsRouter);
router.use(offersRouter);
router.use(jobsRouter);
router.use(businessesRouter);
router.use(messagesRouter);
router.use(notificationsRouter);
router.use(devicesRouter);
router.use(uploadRouter);
router.use(paymentsRouter);
router.use(ratingsRouter);

export default router;
