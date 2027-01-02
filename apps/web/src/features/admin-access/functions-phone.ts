import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";

import { limitClient } from "../../platform/server/security/client-limit";
import { toResult } from "../../platform/server/server-fn";
import { ADMIN_AUTH_POLICY } from "./domain/admin-auth-policy";
import {
	AdminSmsIdentitySchema,
	AdminSmsCodeSchema,
} from "./domain/admin-input";
import { AdminPhoneSchema } from "./domain/admin-phone";
import { adminRegistration, getAuth } from "./server/auth";
import { phoneOperations } from "./server/phone-operations";

const VerifySchema = z.object({
	phoneNumber: AdminPhoneSchema,
	code: AdminSmsCodeSchema,
});
const ResetSchema = AdminSmsIdentitySchema.extend({
	code: AdminSmsCodeSchema,
	password: z
		.string()
		.min(ADMIN_AUTH_POLICY.password.minLength)
		.max(ADMIN_AUTH_POLICY.password.maxLength),
});

function adminPhoneOperations() {
	return phoneOperations(
		getAuth(),
		(email) => adminRegistration(email)?.phoneNumber ?? null,
	);
}

export const requestAdminSmsFn = createServerFn({ method: "POST" })
	.validator(AdminSmsIdentitySchema)
	.handler(({ data }) =>
		toResult("admin.requestSms", async () => {
			await limitClient("admin_sms");
			await adminPhoneOperations().requestCode(data);
		}),
	);

export const verifyAdminPhoneFn = createServerFn({ method: "POST" })
	.validator(VerifySchema)
	.handler(({ data }) =>
		toResult("admin.verifyPhone", async () => {
			await limitClient("admin_sms_verify");
			await adminPhoneOperations().verifySession(data, getRequestHeaders());
		}),
	);

export const requestAdminPasswordResetFn = createServerFn({ method: "POST" })
	.validator(AdminSmsIdentitySchema)
	.handler(({ data }) =>
		toResult("admin.requestPasswordReset", async () => {
			await limitClient("admin_sms");
			await adminPhoneOperations().requestReset(data);
		}),
	);

export const resetAdminPasswordFn = createServerFn({ method: "POST" })
	.validator(ResetSchema)
	.handler(({ data }) =>
		toResult("admin.resetPassword", async () => {
			await limitClient("admin_sms_verify");
			await adminPhoneOperations().resetPassword(data);
		}),
	);
