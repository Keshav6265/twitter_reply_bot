import os
import boto3
import json
import time
from dotenv import load_dotenv
from botocore.exceptions import ClientError



bots= []

session=boto3.Session(
    aws_access_key_id= os.getenv("AWS_ACCESS_KEY"),
    aws_secret_access_key= os.getenv("AWS_SECRET_KEY"),
)


class LambdaWrapper:
    def __init__(self, lambda_client, iam_resource):
        self.lambda_client = lambda_client
        self.iam_resource = iam_resource


    def invoke_function(self, function_name, function_params, get_log=False):
        try:
            response = self.lambda_client.invoke(
                FunctionName=function_name,
                Payload=json.dumps(function_params),
                LogType="Tail" if get_log else "None",
            )
            print("Invoked function %s."% function_name)
        except ClientError:
            print("Couldn't invoke function %s." % function_name)
            raise
        return response


lambda_client=boto3.client('lambda', region_name='us-east-1')
iam_resource= session.resource('iam')
lambda_interface=LambdaWrapper(lambda_client,iam_resource)

all_bots=[]

while True:
    print("Checking Bots...")
    print("current all bot size:",len(bots))
    with open('./new_bots.json') as f:
        new_bots=json.load(f)
        print("current new bot size:",len(new_bots))
    
    #clear file after it processed
    with open('./new_bots.json',"w+") as f:
        json.dump([],f)

    for bot in new_bots:
        bot["last_ran_ts"]=time.time()
        print("Running lambda on new bot")
        lambda_interface.invoke_function("brobot",bot,get_log=True)

        all_bots.append(bot)

    for bot in all_bots:
        if bot["last_ran_ts"] < (time.time()-bot["interval"]):
             print("Running lambda on old bot")
             lambda_interface.invoke_function("brobot",bot,get_log=True)
             bot["last_ran_ts"]=time.time()
    
    with open("./all_bots.json","w+") as f:
        json.dump(all_bots,f)
    
    time.sleep(2)






