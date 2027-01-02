import {
	FileInput as UiFileInput,
	FileInputDropzone as UiFileInputDropzone,
	FileInputTrigger as UiFileInputTrigger,
} from "@ui-sdk/react/file-input";
import type { ComponentProps } from "react";

function FileInput(props: ComponentProps<typeof UiFileInput>) {
	return <UiFileInput data-slot="file-input" {...props} />;
}

function FileInputDropzone(props: ComponentProps<typeof UiFileInputDropzone>) {
	return <UiFileInputDropzone data-slot="file-input-dropzone" {...props} />;
}

function FileInputTrigger(props: ComponentProps<typeof UiFileInputTrigger>) {
	return <UiFileInputTrigger data-slot="file-input-trigger" {...props} />;
}

export { FileInput, FileInputDropzone, FileInputTrigger };
