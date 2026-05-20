import {initializeApp} from "firebase-admin/app";

initializeApp();

export {createPaymentIntent} from "./paymentIntent";
export {pruneUnverifiedUsersWeekly} from "./pruneUnverifiedUsers";
